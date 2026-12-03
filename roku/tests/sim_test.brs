' Unit tests for the BrightScript sim (source/sim.brs, source/home.brs, source/config.brs). Run by
' tests/roku_brs.test.mjs through brs-cli; prints "RESULT pass=N fail=M". Pattern from kart_roku tests/logic_test.brs.
sub Main()
    t = { pass: 0, fail: 0 }
    TestConfig(t)
    TestLotAndPaths(t)
    TestDecayAndMood(t)
    TestAutonomyPicksTheRightObject(t)
    TestOrdersAndSpots(t)
    TestJobAndCarpool(t)
    TestBills(t)
    TestSocials(t)
    TestFire(t)
    TestPassOut(t)
    TestBuyRules(t)
    TestDeterminism(t)
    TestFullDay(t)
    print "RESULT pass=" + t.pass.ToStr() + " fail=" + t.fail.ToStr()
end sub

sub Check(t as Object, ok as Boolean, name as String)
    if ok then
        t.pass = t.pass + 1
    else
        t.fail = t.fail + 1
        print "FAIL " + name
    end if
end sub

' A world where free will is off and nothing happens on its own unless a test asks.
function QuietWorld() as Object
    cfg = GameConfig()
    cfg.cooking.fireChance = 0
    cfg.breakdown.chancePerUse = 0
    w = NewWorld(cfg, 7)
    w.autonomy = false
    for each n in w.neighbors
        n.job = invalid
    end for
    return w
end function

function Sim(w as Object, minutes as Float) as Object
    StepWorld(w, minutes)
    return w
end function

function FindItem(w as Object, item as String) as Object
    for each o in w.lot.objects
        if o.item = item then return o
    end for
    return invalid
end function

sub TestConfig(t as Object)
    cfg = GameConfig()
    Check(t, ValidateConfig(cfg).Count() = 0, "default config is valid")
    cfg.buy.list.Push("rocket_ship")
    Check(t, ValidateConfig(cfg).Count() = 1, "unknown buy item is reported")
    cat = CatalogData()
    Check(t, cat.fridge_basic.ads.hunger = 40, "catalog ads come from the shared catalog")
    Check(t, cat.desk_pc.w = 2 and cat.desk_pc.d = 2, "composite desk has its own footprint")
end sub

sub TestLotAndPaths(t as Object)
    w = QuietWorld()
    lot = w.lot
    Check(t, lot.rooms.Count() = 4, "starter home: bedroom, bathroom, open kitchen-living, yard (got " + lot.rooms.Count().ToStr() + ")")
    Check(t, WallBetween(lot, 6, 10, 6, 11) = "door", "front door on the south wall")
    Check(t, not CanStep(lot, 3, 10, 3, 11), "walls block walking")
    Check(t, CanStep(lot, 6, 10, 6, 11), "doors let you through")
    p = FindPath(lot, 6, 9, 8, 4, 400)
    Check(t, p <> invalid, "a path from the living room into the bathroom")
    if p <> invalid then
        Check(t, p[p.Count() - 1][0] = 8 and p[p.Count() - 1][1] = 4, "path ends at the goal")
        ok = true
        x = 6
        z = 9
        for each s in p
            if Abs(s[0] - x) + Abs(s[1] - z) <> 1 then ok = false
            if not CanStep(lot, x, z, s[0], s[1]) then ok = false
            x = s[0]
            z = s[1]
        end for
        Check(t, ok, "every path step is one tile and legal")
        Check(t, p.Count() >= 7, "the bathroom path goes round through the door")
    end if
    Check(t, FindPath(lot, 6, 9, 6, 9, 400).Count() = 0, "already there is an empty path")
    Check(t, FindPath(lot, 6, 9, 3, 9, 400) <> invalid, "the goal may be a sofa seat")
    Check(t, Walkable(lot, 6, 9), "open floor is walkable")
    Check(t, not Walkable(lot, 10, 2), "the fridge tile is not")
    sofa = FindItem(w, "sofa_3")
    spots = ObjectSpots(w.cat, sofa)
    Check(t, spots.Count() = 3 and spots[0].face = 2, "a sofa turned to face north has 3 north-facing seats")
end sub

sub TestDecayAndMood(t as Object)
    w = QuietWorld()
    n = w.neighbors[0]
    h0 = n.needs.hunger
    b0 = n.needs.bladder
    Sim(w, 60)
    Check(t, Abs((h0 - n.needs.hunger) - w.cfg.needs.decay.hunger) < 0.6, "hunger drops by its hourly rate")
    Check(t, n.needs.bladder < b0 - 7, "bladder drops faster")
    for each k in w.cfg.needs.ids
        n.needs[k] = 100
    end for
    UpdateMood(w, n)
    hi = n.mood
    for each k in w.cfg.needs.ids
        n.needs[k] = 5
    end for
    UpdateMood(w, n)
    Check(t, hi > 50 and n.mood < -50, "mood follows needs")
    Check(t, MoodLabel(w, hi).text = "Radiant" and MoodLabel(w, n.mood).text = "Miserable", "mood labels")
    for each k in w.cfg.needs.ids
        n.needs[k] = 90
    end for
    AddMoodlet(w, n, "kissed")
    UpdateMood(w, n)
    m1 = n.mood
    Check(t, n.moodlets.Count() = 1, "moodlet added")
    Sim(w, w.cfg.moodlets.kissed.minutes + 1)
    ok = true
    for each ml in n.moodlets
        if ml.id = "kissed" then ok = false
    end for
    Check(t, ok, "moodlets expire")
end sub

sub TestAutonomyPicksTheRightObject(t as Object)
    w = QuietWorld()
    n = w.neighbors[0]
    w.neighbors[1].away = { until: 99999 }
    for each k in w.cfg.needs.ids
        n.needs[k] = 95
    end for
    n.needs.hunger = 8
    Autonomy(w, n)
    Check(t, n.action <> invalid, "hungry neighbor picks something")
    if n.action <> invalid then
        o = ObjectById(w.lot, n.action.obj)
        Check(t, o <> invalid and (o.item = "fridge_basic" or o.item = "stove_basic"), "hunger -> fridge or stove (got " + n.action.act + ")")
    end if
    StopAction(w, n)
    n.needs.hunger = 95
    n.needs.bladder = 5
    Autonomy(w, n)
    Check(t, n.action <> invalid and n.action.act = "use_toilet", "bladder -> toilet")
    StopAction(w, n)
    n.needs.bladder = 95
    n.needs.energy = 5
    Autonomy(w, n)
    ok = false
    if n.action <> invalid then ok = n.action.act = "sleep" or n.action.act = "nap"
    Check(t, ok, "tired -> bed or nap")
    StopAction(w, n)
    n.needs.energy = 95
    n.needs.hygiene = 4
    Autonomy(w, n)
    Check(t, n.action <> invalid and n.action.act = "take_shower", "dirty -> shower")
    StopAction(w, n)
    n.needs.hygiene = 95
    n.needs.fun = 3
    Autonomy(w, n)
    ok = false
    if n.action <> invalid then ok = w.cfg.acts[n.action.act].gains.fun <> invalid
    Check(t, ok, "bored -> something fun")
    ' and it really gets done: walk there and refill
    w2 = QuietWorld()
    w2.autonomy = true
    m = w2.neighbors[0]
    w2.neighbors[1].away = { until: 99999 }
    m.needs.bladder = 10
    Sim(w2, 40)
    Check(t, m.needs.bladder > 80, "free will walks to the toilet and uses it (bladder " + Int(m.needs.bladder).ToStr() + ")")
end sub

sub TestOrdersAndSpots(t as Object)
    w = QuietWorld()
    n = w.neighbors[0]
    sofa = FindItem(w, "sofa_3")
    Enqueue(w, n, "sit", { kind: "object", id: sofa.id })
    Sim(w, 10)
    Check(t, n.action <> invalid and n.action.phase = "do" and n.anim = "sit", "ordered to sit: walks over and sits")
    nSeat = n.action.spotIndex
    n.needs.comfort = 0
    Check(t, n.attach = sofa.id and Int(n.z) = sofa.z, "seated on the sofa itself")
    c0 = n.needs.comfort
    Sim(w, 5)
    Check(t, n.needs.comfort > c0, "sitting is comfortable")
    m = w.neighbors[1]
    Enqueue(w, m, "sit", { kind: "object", id: sofa.id })
    Sim(w, 8)
    ok = m.action <> invalid
    if ok then ok = m.action.phase = "do" and m.action.spotIndex <> nSeat
    Check(t, ok, "two neighbors take different seats")
    CancelAction(w, n, 0)
    Check(t, n.action = invalid and Walkable(w.lot, Int(n.x), Int(n.z)), "cancel stands up onto the floor")
    tv = FindItem(w, "tv_flat")
    Enqueue(w, n, "watch_tv", { kind: "object", id: tv.id })
    Sim(w, 12)
    Check(t, tv.on and n.anim = "sit", "watching TV from the sofa turns it on")
    Enqueue(w, n, "walk_here", { kind: "ground", x: 12, z: 9 })
    Enqueue(w, n, "walk_here", { kind: "ground", x: 4, z: 3 })
    Check(t, n.queue.Count() = 2, "user orders queue up behind a user action")
    CancelAction(w, n, 2)
    Check(t, n.queue.Count() = 1, "cancel a queued order")
    menu = MenuFor(w, n, { kind: "object", id: FindItem(w, "fridge_basic").id })
    Check(t, menu.Count() = 3 and menu[0].label = "Grab a Snack", "fridge menu")
    menu = MenuFor(w, n, { kind: "neighbor", id: m.id })
    Check(t, menu.Count() = 4 and menu[3].disabled = "", "a couple can kiss")
end sub

sub TestJobAndCarpool(t as Object)
    w = QuietWorld()
    n = w.neighbors[0]
    n.job = { career: "helpdesk", level: 0, perf: 0 }
    lv = JobLevel(w, n)
    funds = w.household.funds
    ' 7:00 Monday -> the carpool comes at start - carpoolLead
    Sim(w, lv.start - w.cfg.job.carpoolLead - 420 + 0.6)
    Check(t, n.action <> invalid and n.action.act = "go_to_work", "carpool time: off to work")
    Sim(w, 40)
    Check(t, n.away <> invalid and not n.visible, "rode off with the carpool")
    Sim(w, lv.end - MinuteOfDay(w) + 1)
    Check(t, n.away = invalid and n.visible, "home after the shift")
    Check(t, w.household.funds = funds + lv.pay, "paid for the day")
    Check(t, n.job.perf > 0, "performance grows")
    n.job.perf = w.cfg.job.promoteAt
    n.away = { until: w.t + 1 }
    Sim(w, 2)
    Check(t, n.job.level = 1, "promotion at the threshold")
    ' a weekend has no work
    w2 = QuietWorld()
    w2.neighbors[0].job = { career: "helpdesk", level: 0, perf: 0 }
    w2.t = 5 * 1440 + 420
    Sim(w2, 180)
    Check(t, w2.neighbors[0].away = invalid and w2.neighbors[0].workedDay = -1, "no carpool on Saturday")
    ' finding a job on the computer
    w3 = QuietWorld()
    m = w3.neighbors[1]
    Check(t, m.job = invalid, "Theo starts without a job")
    pc = FindItem(w3, "desk_pc")
    Enqueue(w3, m, "find_job", { kind: "object", id: pc.id })
    Sim(w3, 45)
    Check(t, m.job <> invalid, "the computer finds a job")
end sub

sub TestBills(t as Object)
    w = QuietWorld()
    for each n in w.neighbors
        n.job = invalid
    end for
    f0 = w.household.funds
    Sim(w, (w.cfg.bills.everyDays - 1) * 1440 + w.cfg.bills.atMinute - 420 + 1)
    due = Int(w.cfg.bills.base + LotValue(w.lot, w.cat) * w.cfg.bills.rate)
    Check(t, w.stats.bills = 1 and w.household.funds < f0, "bills arrive every few days")
    Check(t, f0 - w.household.funds >= due, "the bill is base + a share of the home's value")
end sub

sub TestSocials(t as Object)
    w = QuietWorld()
    a = w.neighbors[0]
    b = w.neighbors[1]
    r = Rel(w, a.id, b.id)
    f0 = r.friend
    s0 = a.needs.social
    OrderFromMenu(w, a, { act: "social", social: "chat" }, { kind: "neighbor", id: b.id })
    Sim(w, 3)
    Check(t, b.action <> invalid and b.action.act = "social_recv", "the partner stops to talk")
    Sim(w, 15)
    Check(t, a.needs.social > s0, "chatting fills social")
    Check(t, r.friend <> f0, "chatting changes the friendship")
    Check(t, w.stats.socials = 1, "one social done")
    ' kissing needs romance
    w2 = QuietWorld()
    r2 = Rel(w2, "n1", "n2")
    r2.romance = 0
    menu = MenuFor(w2, w2.neighbors[0], { kind: "neighbor", id: "n2" })
    Check(t, menu[3].disabled <> "", "no kiss without romance")
end sub

sub TestFire(t as Object)
    w = QuietWorld()
    w.cfg.cooking.fireChance = 1.0
    n = w.neighbors[0]
    stove = FindItem(w, "stove_basic")
    Enqueue(w, n, "cook_meal", { kind: "object", id: stove.id })
    Sim(w, 30)
    Check(t, stove.fire, "a meal can catch fire")
    Check(t, ActsFor(w, stove)[0] = "put_out_fire", "a burning stove only offers putting it out")
    w.autonomy = true
    Sim(w, 30)
    Check(t, not stove.fire and stove.broken, "free will rushes to put it out; the stove needs a repair")
    Enqueue(w, n, "repair", { kind: "object", id: stove.id })
    Sim(w, 60)
    Check(t, not stove.broken, "repaired")
    ' left alone, the fire crew comes
    w2 = QuietWorld()
    s2 = FindItem(w2, "stove_basic")
    StartFire(w2, s2, w2.neighbors[0])
    f0 = w2.household.funds
    Sim(w2, w2.cfg.cooking.burnOutMinutes + 1)
    Check(t, not s2.fire and w2.household.funds = f0 - w2.cfg.cooking.crewFee, "the fire crew charges a fee")
end sub

sub TestPassOut(t as Object)
    w = QuietWorld()
    n = w.neighbors[0]
    n.needs.energy = 0.01
    Sim(w, 1)
    Check(t, n.action <> invalid and n.action.act = "pass_out" and n.anim = "floor", "zero energy: passes out on the floor")
    Sim(w, w.cfg.faint.minutes + 1)
    Check(t, n.action = invalid and n.needs.energy > 10, "wakes up later")
    n.needs.bladder = 0.05
    Sim(w, 1)
    Check(t, n.needs.hygiene < 1 and n.needs.bladder > 90, "bladder accident")
end sub

sub TestBuyRules(t as Object)
    w = QuietWorld()
    lot = w.lot
    Check(t, CanPlace(lot, w.cat, "chair_dining", 7, 7, 0, "").ok, "a chair fits on open floor")
    Check(t, not CanPlace(lot, w.cat, "chair_dining", 10, 2, 0, "").ok, "not on top of the fridge")
    Check(t, CanPlace(lot, w.cat, "sofa_2", 6, 3, 0, "").reason = "A wall is in the way", "not across a wall")
    Check(t, not CanPlace(lot, w.cat, "chair_dining", 5, 14, 0, "").ok, "not on the road")
    fr = FindItem(w, "fridge_basic")
    Check(t, CanPlace(lot, w.cat, "fridge_basic", fr.x, fr.z, fr.rot, fr.id).ok, "moving an object may overlap itself")
    o = AddObject(lot, "chair_dining", 7, 7, 1)
    RebuildLot(lot, w.cat, w.cfg)
    Check(t, not Walkable(lot, 7, 7), "a placed chair blocks its tile")
    Check(t, ObjectAt(lot, w.cat, 7, 7).id = o.id, "and can be found there")
end sub

sub TestDeterminism(t as Object)
    a = NewWorld(GameConfig(), 3)
    b = NewWorld(GameConfig(), 3)
    StepWorld(a, 600)
    StepWorld(b, 600)
    same = true
    for i = 0 to 1
        for each k in a.cfg.needs.ids
            if Abs(a.neighbors[i].needs[k] - b.neighbors[i].needs[k]) > 0.0001 then same = false
        end for
        if Abs(a.neighbors[i].x - b.neighbors[i].x) > 0.0001 then same = false
    end for
    Check(t, same, "same seed, same story")
    Check(t, a.stats.autos > 3, "free will keeps them busy (" + a.stats.autos.ToStr() + " choices)")
end sub

' Two days with free will on: nobody should end up miserable, and the household earns money.
sub TestFullDay(t as Object)
    w = NewWorld(GameConfig(), 11)
    StepWorld(w, 2 * 1440)
    low = 100
    for each n in w.neighbors
        for each k in ["hunger", "energy", "bladder", "hygiene"]
            if n.needs[k] < low then low = n.needs[k]
        end for
    end for
    print "FULLDAY autos=" + w.stats.autos.ToStr() + " actions=" + w.stats.actions.ToStr() + " socials=" + w.stats.socials.ToStr() + " paid=" + w.stats.paid.ToStr() + " fires=" + w.stats.fires.ToStr() + " faints=" + w.stats.faints.ToStr() + " low=" + Int(low).ToStr() + " funds=" + w.household.funds.ToStr()
    Check(t, w.stats.paid > 0, "went to work and got paid")
    Check(t, w.stats.actions > 20, "lots of things done")
    Check(t, w.stats.faints = 0, "nobody passed out")
    Check(t, low > 5, "basic needs looked after by free will")
end sub
