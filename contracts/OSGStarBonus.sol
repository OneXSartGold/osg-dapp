// SPDX-License-Identifier: MIT
pragma solidity 0.8.34;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 *  OSGStarBonus
 *  ────────────
 *  Star Rewards Bonus S1–S5, paid ON TOP OF the Referral v6 levels, rank
 *  bonus and spot. Nothing in Referral v6 changes.
 *
 *  THE RULE
 *   S1 = the member holds an ACTIVE rank of at least R1 in Referral v6,
 *        AND three DIFFERENT legs each hold a wallet with an ACTIVE rank
 *        of at least R1, at most 50 levels below the member,
 *        AND each of these four wallets holds, right now, at least the
 *        stake R1 asks for (v6 stakeOf >= tiers(1).selfStakeNeeded).
 *   Sn (n = 2..5) = three DIFFERENT legs each hold a wallet with an
 *        ACTIVE Star of at least S(n-1) in this contract, at most 50
 *        levels below the member. The member's own rank is not used.
 *   A leg is one of the member's directs and everyone under them.
 *   "Active rank" is Referral v6's own test: rankOf >= 1 and the rank
 *   was proved within RANK_VALIDITY (8 days). "Active Star" = a proof
 *   in this contract that has not ended (a proof made today counts as
 *   active although it earns from tomorrow; it was checked when made).
 *   Only the member's one proved Star earns; Stars do not add up.
 *
 *  PROOF
 *   The member hands in the three leg wallets (the app finds them):
 *   ranked wallets for S1, Star wallets for S2..S5.
 *   The contract climbs from each wallet with Referral v6 referrerOf,
 *   checks it reaches the member within 50 steps, and takes the wallet
 *   just under the member as that leg's direct. The three directs must
 *   differ. Nothing is taken on trust from the caller.
 *   A proof starts earning from the NEXT pool day. An S1 proof lasts
 *   until the first of the four ranks it used runs out (each
 *   rankProvedAt + RANK_VALIDITY), rounded DOWN to a whole day. An Sn
 *   proof (n >= 2) lasts until the first of its three leg Stars ends. Proving again while a
 *   proof is running keeps the old proof for the rest of today (a
 *   one-day "tail") and starts the new one tomorrow, so no day is paid
 *   twice and no day is lost.
 *   Every collect() re-checks what the proof used first (S1: the four
 *   ranks and stakes; S2..S5: the three leg Stars); anyone may call
 *   check(member) or checkMany(members) at any time. Either ends a proof from today when something it used
 *   is no longer active.
 *
 *  MONEY
 *   This contract never holds tokens. It records what each member is
 *   owed and hands it to Referral v6 grantAirdrop(); the member then
 *   collects it from Referral v6 (claimAirdrop / claimAll), out of the
 *   v6 TASK share of the daily referral budget.
 *
 *  RATES ARE CEILINGS ("up to")
 *   Days are Referral v6 pool days (poolStart + d * 1 day).
 *   Each day d has a weight W_d = the sum of the daily rates of every
 *   proof counting that day. That day pays every proof
 *       rate x scale_d,   scale_d = min(1, dailyBudget / W_d)
 *   so the whole contract never earns more than dailyBudget in a day,
 *   and when more members qualify than the budget covers, every Star
 *   is cut by the same share. A day is settled once it is over; the
 *   day in progress earns nothing until then.
 *
 *  OWNER (Ownable2Step) — hard limits
 *   dailyBudget       0 .. MAX_DAILY_BUDGET (0 = stop earning); takes
 *                     effect from the NEXT pool day, never mid-day.
 *   rates             propose -> RATE_DELAY (48 h) -> apply; each rate
 *                     <= MAX_RATE and S1 <= S2 <= ... <= S5. New rates
 *                     apply to proofs made after the change.
 *   pause / unpause   prove and collect stop; days keep settling.
 *   guardian          may pause only.
 *   renounceOwnership disabled.
 *
 *  KNOWN AND ACCEPTED
 *   - One person can build three ranked legs from their own wallets.
 *     Each needs the R1 stake while proving; the same risk exists for
 *     the v6 rank bonus.
 *   - Stake is read when a proof is made, checked or collected, not in
 *     between. A stake source with instant exit would let one stake
 *     serve many wallets: never let v6 count such a source.
 *   - An S2..S5 re-check reads the leg Stars, not the stakes under
 *     them: check the lowest Stars first (checkMany does it in order).
 *   - v6 reads a failing stake source as zero, so a broken source ends
 *     S1 proofs that depend on it when they are checked.
 *   - If a rank or stake used by a proof drops before its 8 days end, the finished
 *     days before anyone notices (collect, check or a new proof) are
 *     still paid; at most the proof's window (<= 8 days).
 */

interface IReferralV6Star {
    function rankOf(address user) external view returns (uint8);
    function rankProvedAt(address user) external view returns (uint256);
    function referrerOf(address user) external view returns (address);
    function poolStart() external view returns (uint256);
    function RANK_VALIDITY() external view returns (uint256);
    function stakeOf(address user) external view returns (uint256);
    function tiers(uint256 r) external view returns (
        uint256 directsNeeded, uint256 selfStakeNeeded, uint256 teamStakeNeeded, uint256 monthlyPayout
    );
    function grantAirdrop(address user, uint256 amount) external;
}

contract OSGStarBonus is Ownable2Step, Pausable, ReentrancyGuard {
    // ------------------------------------------------------------------
    //  Constants
    // ------------------------------------------------------------------
    string  public constant VERSION          = "1.5";
    uint8   public constant MAX_STAR         = 5;
    uint256 public constant LEGS             = 3;
    uint256 public constant MAX_DEPTH        = 50;
    uint256 public constant MAX_RATE         = 1_000e18;   // per Star per day
    uint256 public constant MAX_DAILY_BUDGET = 2_000e18;
    uint256 public constant RATE_DELAY       = 48 hours;
    uint256 public constant MAX_SYNC_DAYS    = 120;        // per call
    uint256 internal constant ONE            = 1e18;

    // ------------------------------------------------------------------
    //  Immutable links
    // ------------------------------------------------------------------
    IReferralV6Star public immutable referral;
    uint256 public immutable poolStart;
    uint256 public immutable rankValidity;

    // ------------------------------------------------------------------
    //  Settings
    // ------------------------------------------------------------------
    uint256[6] public rate;            // rate[1..5], OSG per day (18 dec)
    uint256    public dailyBudget;     // OSG per day for all Stars together
    uint256    public nextBudget;      // waits for nextBudgetDay
    uint256    public nextBudgetDay;   // 0 = no change waiting
    address    public guardian;

    uint256[6] public pendingRate;
    uint256    public pendingRateAt;   // 0 = nothing proposed

    // ------------------------------------------------------------------
    //  Day ledger
    // ------------------------------------------------------------------
    /// First day not yet settled. Days < syncedDay are final.
    uint256 public syncedDay;
    /// Weight of every proof that counts the day `syncedDay`.
    uint256 public activeWeight;
    /// Weight that stops counting from day d on.
    mapping(uint256 => uint256) public expiringWeight;
    /// Weight that starts counting on day d.
    mapping(uint256 => uint256) public startingWeight;
    /// Sum of scale over all settled days before d (1e18 = full rate).
    mapping(uint256 => uint256) public accAt;
    /// Scale paid for a settled day (for the app and audits).
    mapping(uint256 => uint256) public scaleOf;

    // ------------------------------------------------------------------
    //  Members
    // ------------------------------------------------------------------
    struct Proof {
        uint8   star;       // 0 = none
        uint64  fromDay;    // first day counted
        uint64  endDay;     // first day NOT counted
        uint256 weight;     // OSG per day at full rate
    }
    mapping(address => Proof) public proofOf;
    mapping(address => address[3]) internal legsOf;   // leg directs, for views
    mapping(address => address[3]) internal rankedOf; // the ranked leg wallets used
    mapping(address => uint256) public owed;          // settled, not yet granted
    /// The last day of a replaced proof, paid once that day is settled.
    struct Tail { uint64 day; uint8 star; uint256 weight; }
    mapping(address => Tail) public tailOf;
    mapping(address => uint256) public granted;       // total handed to v6

    uint256 public totalGranted;

    // ------------------------------------------------------------------
    //  Events
    // ------------------------------------------------------------------
    event StarProved(address indexed member, uint8 star, uint256 fromDay, uint256 endDay, uint256 weight, address[3] legDirects);
    event StarEnded(address indexed member, uint8 star, uint256 endDay, string reason);
    event Collected(address indexed member, uint256 amount);
    event DaySettled(uint256 indexed day, uint256 weight, uint256 scale);
    event DailyBudgetSet(uint256 amount, uint256 fromDay);
    event RatesProposed(uint256[6] rates, uint256 applyAfter);
    event RatesApplied(uint256[6] rates);
    event RatesCancelled();
    event GuardianSet(address guardian);

    // ------------------------------------------------------------------
    //  Errors
    // ------------------------------------------------------------------
    error BadStar();
    error RankNotActive(address who);
    error StakeTooLow(address who);
    error StarNotActive(address leg);
    error SelfLeg();
    error NotInYourTeam(address leg);
    error TooDeep(address leg);
    error SameLeg(address legDirect);
    error ExpiresTooSoon();
    error NothingOwed();
    error BadSetting(uint8 code);
    error NotGuardian();
    error TooEarly();
    error NothingProposed();
    error Behind();
    error Disabled();
    error ZeroAddress();

    constructor(address _referral, address _owner, uint256 _dailyBudget) Ownable(_owner) {
        if (_referral == address(0) || _owner == address(0)) revert ZeroAddress();
        referral     = IReferralV6Star(_referral);
        poolStart    = referral.poolStart();
        rankValidity = referral.RANK_VALIDITY();
        if (poolStart == 0 || poolStart > block.timestamp || rankValidity == 0 || rankValidity > 30 days)
            revert BadSetting(1);
        if (_dailyBudget > MAX_DAILY_BUDGET) revert BadSetting(2);

        rate[1] =   5e18;
        rate[2] =  15e18;
        rate[3] =  25e18;
        rate[4] =  50e18;
        rate[5] = 100e18;
        dailyBudget = _dailyBudget;

        syncedDay = today();
        // accAt[syncedDay] = 0
        emit DailyBudgetSet(_dailyBudget, syncedDay);
    }

    // ==================================================================
    //  Days
    // ==================================================================
    function today() public view returns (uint256) {
        return (block.timestamp - poolStart) / 1 days;
    }

    /// Settle finished days, at most `maxDays` of them. Anyone may call.
    /// Returns true when every finished day is settled.
    function sync(uint256 maxDays) public returns (bool) {
        uint256 t = today();
        uint256 d = syncedDay;
        uint256 w = activeWeight;
        uint256 acc = accAt[d];
        uint256 budget = dailyBudget;
        uint256 n;
        while (d < t && n < maxDays) {
            if (nextBudgetDay != 0 && d >= nextBudgetDay) {
                budget = nextBudget;
                dailyBudget = budget;
                nextBudgetDay = 0;
            }
            uint256 sc = ONE;
            if (w > budget) sc = (budget * ONE) / w;
            scaleOf[d] = sc;
            emit DaySettled(d, w, sc);
            acc += sc;
            d += 1;
            accAt[d] = acc;
            w = w + startingWeight[d] - expiringWeight[d];
            n += 1;
        }
        syncedDay = d;
        activeWeight = w;
        return d == t;
    }

    function _syncAll() internal {
        if (!sync(MAX_SYNC_DAYS)) revert Behind();
    }

    // ==================================================================
    //  Proving a Star
    // ==================================================================
    /// The caller proves Star `star` with one ranked wallet from each of
    /// three different legs.
    function proveStar(uint8 star, address[3] calldata legWallets) external whenNotPaused nonReentrant {
        if (star == 0 || star > MAX_STAR) revert BadStar();
        _syncAll();
        address m = msg.sender;

        uint256 t = syncedDay;                       // == today()
        (uint256 endDay, address[3] memory directs) = _checkLegs(m, star, legWallets, t);
        uint256 startDay = t + 1;                    // earning starts tomorrow
        if (endDay <= startDay) revert ExpiresTooSoon();

        _endIfInvalid(m);                            // an old proof that broke today
                                                     // is ended, never kept as a tail
        _settle(m);                                  // bank finished days
        _retire(m, t);                               // old proof: keep today only

        uint256 w = rate[star];
        proofOf[m] = Proof(star, uint64(startDay), uint64(endDay), w);
        legsOf[m]  = directs;
        rankedOf[m] = legWallets;
        startingWeight[startDay] += w;
        expiringWeight[endDay] += w;

        emit StarProved(m, star, startDay, endDay, w, directs);
    }

    /// End a proof early if anything it relied on is no longer there.
    /// Anyone may call; it only ever shortens a proof.
    function check(address member) external nonReentrant {
        _syncAll();
        _endIfInvalid(member);
    }

    /// check() for a list, in the order given: put the lowest Stars first.
    function checkMany(address[] calldata members) external nonReentrant {
        _syncAll();
        for (uint256 i = 0; i < members.length; i++) _endIfInvalid(members[i]);
    }

    function _endIfInvalid(address member) internal {
        Proof memory p = proofOf[member];
        uint256 t = syncedDay;
        if (p.star == 0 || p.endDay <= t) return;
        address[3] memory rw = rankedOf[member];
        bool ok = true;
        bool todayOk = true;   // Sn: every failing leg still held the Star today (its tail)
        if (p.star == 1) {
            uint256 need = _stakeNeeded();
            ok = _holdsR1(member, need);
            for (uint256 i = 0; ok && i < LEGS; i++) ok = _holdsR1(rw[i], need);
            todayOk = false;
        } else {
            for (uint256 i = 0; i < LEGS; i++) {
                Proof memory lp = proofOf[rw[i]];
                if (lp.star >= p.star - 1 && lp.endDay > t) continue;
                ok = false;
                Tail memory tl = tailOf[rw[i]];
                if (!(tl.weight != 0 && tl.day == t && tl.star >= p.star - 1)) todayOk = false;
            }
        }
        if (ok) return;
        _settle(member);
        if (todayOk && p.fromDay <= t && p.endDay > t + 1) {
            // a leg re-proved a lower Star today: its old Star still covers
            // today, so this proof keeps today and stops from tomorrow
            expiringWeight[p.endDay] -= p.weight;
            expiringWeight[t + 1] += p.weight;
            proofOf[member].endDay = uint64(t + 1);
            emit StarEnded(member, p.star, t + 1, "leg Star lowered");
        } else if (todayOk && p.fromDay <= t && p.endDay == t + 1) {
            // already ends tonight
        } else {
            _drop(member, t);
            emit StarEnded(member, p.star, t, p.star == 1 ? "rank or stake no longer there" : "leg Star no longer active");
        }
    }

    // ==================================================================
    //  Collecting
    // ==================================================================
    /// Hand everything owed to Referral v6. The member then collects it
    /// there with claimAirdrop() or claimAll().
    function collect() external whenNotPaused nonReentrant {
        _syncAll();
        address m = msg.sender;
        _endIfInvalid(m);
        _settle(m);
        uint256 amt = owed[m];
        if (amt == 0) revert NothingOwed();
        owed[m] = 0;
        granted[m] += amt;
        totalGranted += amt;
        referral.grantAirdrop(m, amt);
        emit Collected(m, amt);
    }

    // ==================================================================
    //  Internals
    // ==================================================================
    /// Checks the member and the three legs for Star `star`; returns the
    /// first day the proof no longer counts and the three leg directs.
    function _checkLegs(address m, uint8 star, address[3] calldata legWallets, uint256 t)
        internal
        view
        returns (uint256 endDay, address[3] memory directs)
    {
        endDay = type(uint256).max;
        uint256 need;
        if (star == 1) {                                       // S1: own R1 and its stake
            need = _stakeNeeded();
            endDay = _dayOf(_activeUntil(m, need));
        }
        for (uint256 i = 0; i < LEGS; i++) {
            address leg = legWallets[i];
            if (leg == m) revert SelfLeg();
            uint256 e;
            if (star == 1) {
                e = _dayOf(_activeUntil(leg, need));           // R1 or higher, and its stake
            } else {
                Proof memory lp = proofOf[leg];                // S(n-1) or higher
                if (lp.star < star - 1 || lp.endDay <= t) revert StarNotActive(leg);
                e = lp.endDay;
            }
            if (e < endDay) endDay = e;
            address dct = _legDirect(m, leg);
            for (uint256 j = 0; j < i; j++) if (directs[j] == dct) revert SameLeg(dct);
            directs[i] = dct;
        }
    }

    function _dayOf(uint256 ts) internal view returns (uint256) {
        return (ts - poolStart) / 1 days;                       // round down
    }

    /// Stake Referral v6 asks for R1 today.
    function _stakeNeeded() internal view returns (uint256 need) {
        (, need, , ) = referral.tiers(1);
    }

    /// Time until which `who` holds an active R1 or higher; reverts if
    /// the rank is not active or its stake is not there now.
    function _activeUntil(address who, uint256 need) internal view returns (uint256) {
        if (!_rankActive(who)) revert RankNotActive(who);
        if (referral.stakeOf(who) < need) revert StakeTooLow(who);
        return referral.rankProvedAt(who) + rankValidity;
    }

    function _holdsR1(address who, uint256 need) internal view returns (bool) {
        return _rankActive(who) && referral.stakeOf(who) >= need;
    }

    function _rankActive(address who) internal view returns (bool) {
        if (referral.rankOf(who) == 0) return false;
        return block.timestamp <= referral.rankProvedAt(who) + rankValidity;
    }

    /// Climb from `leg` to `member`; return the wallet just under member.
    function _legDirect(address member, address leg) internal view returns (address) {
        address cur = leg;
        for (uint256 i = 0; i < MAX_DEPTH; i++) {
            address up = referral.referrerOf(cur);
            if (up == member) return cur;
            if (up == address(0)) revert NotInYourTeam(leg);
            cur = up;
        }
        revert TooDeep(leg);
    }

    /// Move everything earned by settled days into owed.
    function _settle(address m) internal {
        Tail memory tl = tailOf[m];
        if (tl.weight != 0 && syncedDay > tl.day) {
            owed[m] += (tl.weight * (accAt[uint256(tl.day) + 1] - accAt[tl.day])) / ONE;
            delete tailOf[m];
        }
        Proof storage p = proofOf[m];
        if (p.star == 0) return;
        uint256 upTo = syncedDay < p.endDay ? syncedDay : p.endDay;
        if (upTo > p.fromDay) {
            uint256 earned = (p.weight * (accAt[upTo] - accAt[p.fromDay])) / ONE;
            owed[m] += earned;
            p.fromDay = uint64(upTo);
        }
        if (upTo == p.endDay) {
            // window over and fully paid: clear it
            emit StarEnded(m, p.star, p.endDay, "window ended");
            delete proofOf[m];
            delete legsOf[m];
            delete rankedOf[m];
        }
    }

    /// Stop an (already settled) proof from counting day t onward.
    function _drop(address m, uint256 t) internal {
        Proof storage p = proofOf[m];
        if (p.star == 0) return;
        if (p.endDay > t) {
            if (p.fromDay > t) startingWeight[p.fromDay] -= p.weight;   // not started yet
            else activeWeight -= p.weight;                              // counting today
            expiringWeight[p.endDay] -= p.weight;
        }
        delete proofOf[m];
        delete legsOf[m];
        delete rankedOf[m];
    }

    /// A new proof replaces this one: a proof counting today keeps today
    /// (as a tail paid once today is settled); one not started yet goes.
    function _retire(address m, uint256 t) internal {
        Proof storage p = proofOf[m];
        if (p.star != 0 && p.fromDay <= t && p.endDay > t + 1) {
            // stays in activeWeight for today, stops from tomorrow
            expiringWeight[p.endDay] -= p.weight;
            expiringWeight[t + 1] += p.weight;
            tailOf[m] = Tail(uint64(t), p.star, p.weight);
            delete proofOf[m];
            delete legsOf[m];
            delete rankedOf[m];
        } else if (p.star != 0 && p.fromDay <= t && p.endDay == t + 1) {
            // already ends tonight: today stays as it is
            tailOf[m] = Tail(uint64(t), p.star, p.weight);
            delete proofOf[m];
            delete legsOf[m];
            delete rankedOf[m];
        } else {
            _drop(m, t);
        }
    }

    // ==================================================================
    //  Views
    // ==================================================================
    /// What `m` would have owed after settling every finished day.
    function pending(address m) external view returns (uint256 amount) {
        amount = owed[m];
        uint256 t = today();
        Tail memory tl = tailOf[m];
        Proof memory p = proofOf[m];
        uint256 upTo = p.star == 0 ? 0 : (t < p.endDay ? t : p.endDay);
        bool tailDue = tl.weight != 0 && t > tl.day;
        bool proofDue = p.star != 0 && upTo > p.fromDay;
        if (!tailDue && !proofDue) return amount;
        uint256[] memory accs = _replay(t);
        uint256 base = syncedDay;
        if (tailDue) amount += (tl.weight * (_accOf(accs, base, uint256(tl.day) + 1) - _accOf(accs, base, tl.day))) / ONE;
        if (proofDue) amount += (p.weight * (_accOf(accs, base, upTo) - _accOf(accs, base, p.fromDay))) / ONE;
    }

    /// Day sums from syncedDay to `last`, replaying unsettled days in
    /// memory exactly as sync() would. accs[i] = sum before day syncedDay+i.
    function _replay(uint256 last) internal view returns (uint256[] memory accs) {
        uint256 d = syncedDay;
        accs = new uint256[](last > d ? last - d + 1 : 1);
        accs[0] = accAt[d];
        uint256 w = activeWeight;
        uint256 budget = dailyBudget;
        uint256 nbd = nextBudgetDay;
        for (uint256 i = 0; d + i < last; i++) {
            if (nbd != 0 && d + i >= nbd) { budget = nextBudget; nbd = 0; }
            accs[i + 1] = accs[i] + (w > budget ? (budget * ONE) / w : ONE);
            w = w + startingWeight[d + i + 1] - expiringWeight[d + i + 1];
        }
    }

    function _accOf(uint256[] memory accs, uint256 base, uint256 day) internal view returns (uint256) {
        return day <= base ? accAt[day] : accs[day - base];
    }

    function starOf(address m)
        external
        view
        returns (uint8 star, uint256 fromDay, uint256 endDay, uint256 weight, bool active)
    {
        Proof memory p = proofOf[m];
        return (p.star, p.fromDay, p.endDay, p.weight, p.star != 0 && p.endDay > today());
    }

    /// The leg directs and the ranked leg wallets of `m`'s current proof.
    function proofLegs(address m) external view returns (address[3] memory directs, address[3] memory wallets) {
        return (legsOf[m], rankedOf[m]);
    }

    function rates() external view returns (uint256[6] memory) {
        return rate;
    }

    /// Scale today would get with today's weight and budget (1e18 = full
    /// rate), also when finished days are not settled yet.
    function currentScale() external view returns (uint256) {
        uint256 t = today();
        uint256 w = activeWeight;
        for (uint256 d = syncedDay; d < t; d++) w = w + startingWeight[d + 1] - expiringWeight[d + 1];
        uint256 budget = nextBudgetDay != 0 && t >= nextBudgetDay ? nextBudget : dailyBudget;
        return w > budget ? (budget * ONE) / w : ONE;
    }

    // ==================================================================
    //  Owner
    // ==================================================================
    function setDailyBudget(uint256 amount) external onlyOwner {
        if (amount > MAX_DAILY_BUDGET) revert BadSetting(2);
        _syncAll();                 // finished days keep the old budget
        // A change already due today must govern today: commit it first.
        if (nextBudgetDay != 0 && nextBudgetDay <= syncedDay) dailyBudget = nextBudget;
        uint256 from = syncedDay + 1;  // today keeps its budget too
        nextBudget = amount;
        nextBudgetDay = from;
        emit DailyBudgetSet(amount, from);
    }

    function proposeRates(uint256[6] calldata r) external onlyOwner {
        if (r[0] != 0) revert BadSetting(3);
        for (uint256 s = 1; s <= MAX_STAR; s++) {
            if (r[s] == 0 || r[s] > MAX_RATE) revert BadSetting(4);
            if (s > 1 && r[s] < r[s - 1]) revert BadSetting(5);
        }
        pendingRate = r;
        pendingRateAt = block.timestamp + RATE_DELAY;
        emit RatesProposed(r, pendingRateAt);
    }

    function applyRates() external onlyOwner {
        if (pendingRateAt == 0) revert NothingProposed();
        if (block.timestamp < pendingRateAt) revert TooEarly();
        rate = pendingRate;
        pendingRateAt = 0;
        emit RatesApplied(rate);
    }

    function cancelRates() external onlyOwner {
        if (pendingRateAt == 0) revert NothingProposed();
        pendingRateAt = 0;
        emit RatesCancelled();
    }

    function setGuardian(address g) external onlyOwner {
        guardian = g;
        emit GuardianSet(g);
    }

    function pause() external {
        if (msg.sender != owner() && msg.sender != guardian) revert NotGuardian();
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function renounceOwnership() public pure override {
        revert Disabled();
    }
}
