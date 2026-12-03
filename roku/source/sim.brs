' The simulation: needs, mood, free will, walking, interactions, socials, the job and carpool, bills, fire and
' breakdowns. Pure and deterministic: no clock, no Rnd(); randomness is Rand(w) from the world's seed.
' A BrightScript port of the core rules the phone game's sim (src/sim) follows, trimmed for one household.

function NewWorld(cfg as Object, seed as Integer) as Object
    cat = CatalogData()
    w = { cfg: cfg, cat: cat, lot: StarterLot(cfg), t: cfg.time.startMinute + 0.0, speed: 1, rng: 1234567& + seed, neighbors: [], rels: {}, events: [], autonomy: cfg.autonomy.enabled, sel: 0, fx: [], stats: { actions: 0, autos: 0, socials: 0, fires: 0, paid: 0, bills: 0, faints: 0, walked: 0, promotions: 0, cooked: 0 } }
    w.household = { name: cfg.household.name, funds: cfg.household.funds }
    w.nextBillT = (cfg.bills.everyDays - 1) * 1440 + cfg.bills.atMinute + 0.0
    spawn = [[6, 9], [7, 8], [5, 8], [8, 8]]
    i = 0
    for each m in cfg.household.members
        n = { id: m.id, first: m.first, sprite: m.sprite, needs: {}, mood: 0, moodlets: [], x: spawn[i][0] + 0.5, z: spawn[i][1] + 0.5, facing: 0, path: [], action: invalid, queue: [], idle: 0, away: invalid, job: invalid, anim: "idle", attach: "", privacy: false, visible: true, skill: { cooking: 0 }, workedDay: -1, lastAuto: "" }
        for each k in cfg.needs.ids
            n.needs[k] = cfg.needs.start + 0.0
        end for
        n.needs.room = 60.0
        if m.job <> "" then n.job = { career: m.job, level: m.level, perf: 0 }
        w.neighbors.Push(n)
        i = i + 1
    end for
    if w.neighbors.Count() >= 2 then
        w.rels[RelKey(w.neighbors[0].id, w.neighbors[1].id)] = { friend: cfg.household.rel.friend + 0.0, romance: cfg.household.rel.romance + 0.0 }
    end if
    for each n in w.neighbors
        UpdateMood(w, n)
    end for
    return w
end function

' Park-Miller generator on a 64-bit integer: Rand(w) is in [0, 1).
function Rand(w as Object) as Float
    w.rng = (w.rng * 16807&) mod 2147483647&
    return (w.rng - 1) / 2147483646.0
end function

function RelKey(a as String, b as String) as String
    if a < b then return a + "|" + b
    return b + "|" + a
end function

function Rel(w as Object, a as String, b as String) as Object
    k = RelKey(a, b)
    if w.rels[k] = invalid then w.rels[k] = { friend: 0.0, romance: 0.0 }
    return w.rels[k]
end function

sub Notify(w as Object, text as String, kind as String)
    w.events.Push({ t: w.t, text: text, kind: kind })
end sub

function Day(w as Object) as Integer
    return Int(w.t / 1440) + w.cfg.time.startDay
end function

function MinuteOfDay(w as Object) as Float
    return w.t - Int(w.t / 1440) * 1440
end function

function Weekday(w as Object) as Integer
    return (Day(w) - 1) mod 7
end function

function ClockText(w as Object) as String
    m = Int(MinuteOfDay(w))
    h = m \ 60
    mm = m mod 60
    ap = "am"
    if h >= 12 then ap = "pm"
    h12 = h mod 12
    if h12 = 0 then h12 = 12
    s = mm.ToStr()
    if mm < 10 then s = "0" + s
    return h12.ToStr() + ":" + s + " " + ap
end function

function NeighborById(w as Object, id as String) as Dynamic
    for each n in w.neighbors
        if n.id = id then return n
    end for
    return invalid
end function

function Clamp(v as Float, lo as Float, hi as Float) as Float
    if v < lo then return lo
    if v > hi then return hi
    return v
end function

' ---------------------------------------------------------------- the step

' Advance the world by dt game minutes, in sub-steps of at most cfg.time.maxStep.
sub StepWorld(w as Object, dt as Float)
    while dt > 0.0001
        h = dt
        if h > w.cfg.time.maxStep then h = w.cfg.time.maxStep
        StepOnce(w, h)
        dt = dt - h
    end while
end sub

sub StepOnce(w as Object, dt as Float)
    prevMin = MinuteOfDay(w)
    w.t = w.t + dt
    DailyEvents(w, prevMin)
    for each n in w.neighbors
        UpdateNeighbor(w, n, dt)
    end for
    UpdateFires(w)
    i = 0
    while i < w.fx.Count()
        w.fx[i].left = w.fx[i].left - dt
        if w.fx[i].left <= 0 then
            w.fx.Delete(i)
        else
            i = i + 1
        end if
    end while
end sub

sub DailyEvents(w as Object, prevMin as Float)
    cfg = w.cfg
    if w.t >= w.nextBillT then
        amount = Int(cfg.bills.base + LotValue(w.lot, w.cat) * cfg.bills.rate)
        w.household.funds = w.household.funds - amount
        w.stats.bills = w.stats.bills + 1
        Notify(w, "Bills paid: $" + amount.ToStr(), "money")
        if w.household.funds < 0 then Notify(w, cfg.bills.lateText, "warn")
        w.nextBillT = w.nextBillT + cfg.bills.everyDays * 1440
    end if
    m = MinuteOfDay(w)
    today = Day(w)
    for each n in w.neighbors
        if n.job <> invalid and cfg.job.days[Weekday(w)] then
            lv = JobLevel(w, n)
            pick = lv.start - cfg.job.carpoolLead
            leave = lv.start - cfg.job.leaveBy
            if n.away = invalid and n.workedDay <> today and m >= pick and m < leave then
                if n.action = invalid or n.action.act <> "go_to_work" then
                    if n.action <> invalid and n.action.user then n.queue.Unshift(n.action)
                    StopAction(w, n)
                    n.action = { act: "go_to_work", user: true, phase: "new", obj: "", minutes: 0 }
                    Notify(w, "The carpool is here for " + n.first + ".", "job")
                end if
            else if n.away = invalid and n.workedDay <> today and m >= leave and m < lv.end then
                n.workedDay = today
                n.job.perf = n.job.perf - cfg.job.missPenalty
                if n.action <> invalid and n.action.act = "go_to_work" then StopAction(w, n)
                Notify(w, n.first + " missed the carpool.", "warn")
            end if
        end if
    end for
end sub

function JobLevel(w as Object, n as Object) as Object
    return w.cfg.job.careers[n.job.career].levels[n.job.level]
end function

sub UpdateNeighbor(w as Object, n as Object, dt as Float)
    cfg = w.cfg
    ' moodlets expire
    i = 0
    while i < n.moodlets.Count()
        if n.moodlets[i].until <= w.t then
            n.moodlets.Delete(i)
        else
            i = i + 1
        end if
    end while
    if n.away <> invalid then
        Decay(w, n, dt, cfg.needs.awayMult, false)
        if w.t >= n.away.until then ComeHome(w, n)
        UpdateMood(w, n)
        return
    end if
    sleeping = n.action <> invalid and n.action.phase = "do" and n.action.sleep = true
    Decay(w, n, dt, 1.0, sleeping)
    ' room drifts toward the score of the room you are standing in
    tx = Int(n.x)
    tz = Int(n.z)
    if InLot(w.lot, tx, tz) then
        target = w.lot.rooms[w.lot.room[tz * w.lot.w + tx]].score
        n.needs.room = n.needs.room + (target - n.needs.room) * Clamp(cfg.needs.roomRate * dt, 0, 1)
    end if
    ' failures
    if n.needs.energy <= 0 and (n.action = invalid or n.action.act <> "pass_out") and not sleeping then
        StopAction(w, n)
        n.queue.Clear()
        n.action = { act: "pass_out", user: false, phase: "do", minutes: 0, dur: cfg.faint.minutes, anim: "floor", obj: "", gains: { energy: cfg.faint.energyGain }, until: "", sleep: true }
        AddMoodlet(w, n, "passed_out")
        w.stats.faints = w.stats.faints + 1
        Notify(w, n.first + " passed out from exhaustion!", "warn")
    end if
    if n.needs.bladder <= 0 then
        n.needs.bladder = 100.0
        n.needs.hygiene = 0.0
        AddMoodlet(w, n, "accident")
        Notify(w, n.first + " couldn't make it to the bathroom.", "warn")
    end if
    if n.needs.hunger <= 0 then AddMoodlet(w, n, "starving")
    if n.action = invalid and n.queue.Count() > 0 then
        n.action = n.queue.Shift()
        n.action.phase = "new"
    end if
    if n.action = invalid then
        n.anim = "idle"
        n.idle = n.idle + dt
        if w.autonomy and n.idle >= cfg.autonomy.idleMinutes then
            n.idle = 0
            Autonomy(w, n)
        end if
    end if
    if n.action <> invalid then RunAction(w, n, dt)
    UpdateMood(w, n)
end sub

sub Decay(w as Object, n as Object, dt as Float, mult as Float, sleeping as Boolean)
    nd = w.cfg.needs
    for each k in nd.ids
        r = nd.decay[k] * mult
        if sleeping then r = r * nd.sleepMult[k]
        n.needs[k] = Clamp(n.needs[k] - r * dt / 60.0, 0, 100)
    end for
end sub

sub UpdateMood(w as Object, n as Object)
    mw = w.cfg.mood.weights
    s = 0.0
    tw = 0.0
    for each k in w.cfg.needs.ids
        s = s + mw[k] * (n.needs[k] - 50)
        tw = tw + mw[k]
    end for
    m = s / tw * 2
    for each ml in n.moodlets
        m = m + ml.amount
    end for
    n.mood = Clamp(m, -100, 100)
end sub

sub AddMoodlet(w as Object, n as Object, id as String)
    d = w.cfg.moodlets[id]
    if d = invalid then return
    for each ml in n.moodlets
        if ml.id = id then
            ml.until = w.t + d.minutes
            return
        end if
    end for
    n.moodlets.Push({ id: id, text: d.text, amount: d.amount, until: w.t + d.minutes })
end sub

function MoodLabel(w as Object, mood as Float) as Object
    for each l in w.cfg.mood.labels
        if mood >= l.min then return l
    end for
    return w.cfg.mood.labels[w.cfg.mood.labels.Count() - 1]
end function

' ---------------------------------------------------------------- interactions on objects

' The interaction ids object o offers right now (a fire or a breakdown replaces the usual list).
function ActsFor(w as Object, o as Object) as Object
    if o.fire then return ["put_out_fire"]
    if o.broken then return ["repair"]
    out = []
    for each a in w.cat[o.item].acts
        d = w.cfg.acts[a]
        if d <> invalid then
            if not IsOn(d, "hidden") then out.Push(a)
        end if
    end for
    if w.cat[o.item].DoesExist("tags") then
        for each tg in w.cat[o.item].tags
            if tg = "computer" then out.Push("find_job")
        end for
    end if
    return out
end function

' Why neighbor n can't do act on o right now ("" when they can).
function ActBlocked(w as Object, n as Object, o as Object, act as String) as String
    d = w.cfg.acts[act]
    if d.cost <> invalid then
        if w.household.funds < d.cost then return "Not enough money"
    end if
    if act = "find_job" and n.job <> invalid then return "Already has a job"
    if act = "cook_meal" and w.cat[o.item].tags.Count() > 0 and w.cat[o.item].tags[0] = "fridge" then
        st = FindObjectByTag(w, "stove", n)
        if st = invalid then return "Needs a working stove"
    end if
    if SpotFor(w, n, o, act) = invalid then return "Someone is using it"
    return ""
end function

function HasTag(w as Object, o as Object, tag as String) as Boolean
    for each t in w.cat[o.item].tags
        if t = tag then return true
    end for
    return false
end function

function FindObjectByTag(w as Object, tag as String, n as Object) as Dynamic
    best = invalid
    bd = 1e9
    for each o in w.lot.objects
        if not o.broken and not o.fire and HasTag(w, o, tag) then
            d = Abs(o.x + 0.5 - n.x) + Abs(o.z + 0.5 - n.z)
            if d < bd then
                bd = d
                best = o
            end if
        end if
    end for
    return best
end function

' Is spot index si of object o in use by someone other than n?
function SpotTaken(w as Object, n as Object, o as Object, si as Integer) as Boolean
    for each m in w.neighbors
        if m.id <> n.id and m.action <> invalid and m.away = invalid then
            if m.action.obj = o.id and m.action.spotIndex <> invalid then
                if m.action.spotIndex = si then return true
            end if
        end if
    end for
    return false
end function

' Where n would use o for act: { x, z, face, access: [tx, tz], inside, spotIndex } or invalid.
function SpotFor(w as Object, n as Object, o as Object, act as String) as Dynamic
    d = w.cfg.acts[act]
    at = d.at
    spots = ObjectSpots(w.cat, o)
    if at = "view" then
        ' a free seat that faces the object within 5 tiles, else its view spot
        best = invalid
        bd = 99.0
        for each s in w.lot.objects
            if s.id <> o.id and w.cat[s.item].seat then
                ss = ObjectSpots(w.cat, s)
                for si = 0 to ss.Count() - 1
                    p = ss[si]
                    if p.kind = "sit" and p.inside and not SpotTaken(w, n, s, si) then
                        fx = [0, 1, 0, -1][p.face]
                        fz = [1, 0, -1, 0][p.face]
                        dx = (o.x + 0.5) - p.x
                        dz = (o.z + 0.5) - p.z
                        dist = Sqr(dx * dx + dz * dz)
                        if dist < 5.5 and (fx * dx + fz * dz) / (dist + 0.001) > 0.6 and dist < bd then
                            bd = dist
                            best = { obj: s, s: p, si: si }
                        end if
                    end if
                end for
            end if
        end for
        if best <> invalid then
            acc = AccessTile(w, n, best.obj, best.s)
            if acc = invalid then return invalid
            return { x: best.s.x, z: best.s.z, face: best.s.face, access: acc, inside: true, spotIndex: best.si, seatObj: best.obj.id, posture: "sit" }
        end if
        for si = 0 to spots.Count() - 1
            p = spots[si]
            if not p.inside then
                tx = Int(p.x)
                tz = Int(p.z)
                if Walkable(w.lot, tx, tz) then return { x: tx + 0.5, z: tz + 0.5, face: p.face, access: [tx, tz], inside: false, spotIndex: si, posture: "stand" }
            end if
        end for
        return invalid
    end if
    for si = 0 to spots.Count() - 1
        p = spots[si]
        want = false
        if at = "front" then want = not p.inside
        if at = "seat" then want = p.inside and p.kind = "sit"
        if at = "bed" then want = p.inside and p.kind = "lie"
        if at = "inside" then want = p.inside
        if want and not SpotTaken(w, n, o, si) then
            if p.inside then
                acc = AccessTile(w, n, o, p)
                if acc <> invalid then
                    posture = "stand"
                    if p.kind = "sit" then posture = "sit"
                    if p.kind = "lie" then posture = "lie"
                    return { x: p.x, z: p.z, face: p.face, access: acc, inside: true, spotIndex: si, posture: posture }
                end if
            else
                tx = Int(p.x)
                tz = Int(p.z)
                if Walkable(w.lot, tx, tz) or (Int(n.x) = tx and Int(n.z) = tz) then return { x: tx + 0.5, z: tz + 0.5, face: p.face, access: [tx, tz], inside: false, spotIndex: si, posture: "stand" }
            end if
        end if
    end for
    return invalid
end function

' The walkable tile next to o's footprint from which n steps onto an inside spot p: the tile the spot faces if it
' is free, else the closest free neighbour tile with no wall in between.
function AccessTile(w as Object, n as Object, o as Object, p as Object) as Dynamic
    lot = w.lot
    sx = Int(p.x)
    sz = Int(p.z)
    fx = [0, 1, 0, -1][p.face]
    fz = [1, 0, -1, 0][p.face]
    fp = Footprint(w.cat, o)
    ' walk out from the spot along its facing until we leave the footprint
    tx = sx
    tz = sz
    while tx >= fp.x and tx < fp.x + fp.w and tz >= fp.z and tz < fp.z + fp.d
        tx = tx + fx
        tz = tz + fz
    end while
    if Walkable(lot, tx, tz) and StepThroughWall(lot, tx, tz, tx - fx, tz - fz) then return [tx, tz]
    best = invalid
    bd = 1e9
    for z = fp.z - 1 to fp.z + fp.d
        for x = fp.x - 1 to fp.x + fp.w
            inside = x >= fp.x and x < fp.x + fp.w and z >= fp.z and z < fp.z + fp.d
            if not inside and Walkable(lot, x, z) then
                ' must touch the footprint along an edge, with no wall
                cx = x
                if cx < fp.x then cx = fp.x
                if cx > fp.x + fp.w - 1 then cx = fp.x + fp.w - 1
                cz = z
                if cz < fp.z then cz = fp.z
                if cz > fp.z + fp.d - 1 then cz = fp.z + fp.d - 1
                if Abs(cx - x) + Abs(cz - z) = 1 and StepThroughWall(lot, x, z, cx, cz) then
                    dd = Abs(cx - sx) + Abs(cz - sz) + (Abs(x + 0.5 - n.x) + Abs(z + 0.5 - n.z)) * 0.01
                    if dd < bd then
                        bd = dd
                        best = [x, z]
                    end if
                end if
            end if
        end for
    end for
    return best
end function

' ---------------------------------------------------------------- orders

' A player order. target: { kind: "object", id } | { kind: "neighbor", id } | { kind: "ground", x, z }
function Enqueue(w as Object, n as Object, act as String, target as Object) as Boolean
    if n.queue.Count() >= 6 then return false
    a = { act: act, user: true, phase: "new", minutes: 0, obj: "", target: "" }
    if target.kind = "object" then a.obj = target.id
    if target.kind = "neighbor" then a.target = target.id
    if target.kind = "ground" then
        a.gx = target.x
        a.gz = target.z
    end if
    if n.action <> invalid and not n.action.user and n.action.act <> "pass_out" then
        StopAction(w, n)
        n.action = a
    else if n.action = invalid then
        n.action = a
    else
        n.queue.Push(a)
    end if
    n.idle = 0
    return true
end function

' Cancel the current action (index 0) or a queued one (index >= 1).
sub CancelAction(w as Object, n as Object, index as Integer)
    if index = 0 then
        if n.action <> invalid then
            if n.action.act = "pass_out" or n.action.act = "go_to_work" then return
            if n.action.act = "social" or n.action.act = "social_recv" then EndSocialPartner(w, n)
            StopAction(w, n)
        end if
    else if index - 1 < n.queue.Count() then
        n.queue.Delete(index - 1)
    end if
end sub

sub StopAction(w as Object, n as Object)
    if n.action <> invalid then
        o = ObjectById(w.lot, n.action.obj)
        if o <> invalid then
            if o.user = n.id then
                o.user = ""
                o.on = false
            end if
        end if
    end if
    n.action = invalid
    n.path = []
    n.attach = ""
    n.privacy = false
    n.anim = "idle"
    ' step off furniture back onto the floor
    tx = Int(n.x)
    tz = Int(n.z)
    if not Walkable(w.lot, tx, tz) and n.away = invalid then
        best = invalid
        bd = 1e9
        for each d in [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [2, 0], [0, -2], [-2, 0]]
            if Walkable(w.lot, tx + d[0], tz + d[1]) then
                dd = Abs(d[0]) + Abs(d[1])
                if dd < bd then
                    bd = dd
                    best = d
                end if
            end if
        end for
        if best <> invalid then
            n.x = tx + best[0] + 0.5
            n.z = tz + best[1] + 0.5
        end if
    end if
end sub

' ---------------------------------------------------------------- running an action

sub RunAction(w as Object, n as Object, dt as Float)
    a = n.action
    if a.phase = "new" then
        if not BeginAction(w, n, a) then
            if a.user then Notify(w, n.first + " can't do that right now.", "info")
            StopAction(w, n)
            return
        end if
    end if
    if a.phase = "walk" then
        if not WalkAlong(w, n, dt) then return
        Arrive(w, n, a)
        if n.action = invalid then return
    end if
    if a.phase = "wait" then
        n.anim = "idle"
        a.minutes = a.minutes + dt
        if a.minutes > 30 then StopAction(w, n)
        return
    end if
    if a.phase = "do" then DoAction(w, n, a, dt)
end sub

function BeginAction(w as Object, n as Object, a as Object) as Boolean
    cfg = w.cfg
    a.minutes = 0
    if a.act = "go_to_work" then
        return PathTo(w, n, a, w.lot.curb.x, w.lot.curb.z)
    end if
    if a.act = "walk_here" or a.act = "wander" then
        return PathTo(w, n, a, a.gx, a.gz)
    end if
    if a.act = "social" then
        m = NeighborById(w, a.target)
        if m = invalid or m.away <> invalid then return false
        ' stand on a free tile next to the partner
        best = invalid
        bd = 1e9
        mx = Int(m.x)
        mz = Int(m.z)
        if m.action <> invalid and m.action.phase = "walk" and m.path.Count() > 0 then
            ' they are on the move: meet them where they are now
        end if
        for each d in [[0, 1], [1, 0], [0, -1], [-1, 0]]
            tx = mx + d[0]
            tz = mz + d[1]
            if (Walkable(w.lot, tx, tz) and StepThroughWall(w.lot, mx, mz, tx, tz)) or (tx = Int(n.x) and tz = Int(n.z)) then
                dd = Abs(tx + 0.5 - n.x) + Abs(tz + 0.5 - n.z)
                if dd < bd then
                    bd = dd
                    best = [tx, tz]
                end if
            end if
        end for
        if best = invalid then return false
        return PathTo(w, n, a, best[0], best[1])
    end if
    if a.act = "eat" then
        ' find a free chair near here; eat standing if there is none
        best = invalid
        bd = 12.0
        for each o in w.lot.objects
            if HasTag(w, o, "chair") or HasTag(w, o, "chair_dining") then
                sp = SpotFor(w, n, o, "sit")
                if sp <> invalid then
                    dd = Abs(sp.x - n.x) + Abs(sp.z - n.z)
                    if dd < bd then
                        bd = dd
                        best = { o: o, sp: sp }
                    end if
                end if
            end if
        end for
        if best = invalid then
            a.phase = "do"
            a.dur = cfg.acts.eat.minutes
            a.anim = "cook"
            a.gains = cfg.acts.eat.gains
            a.until = "hunger"
            return true
        end if
        a.obj = best.o.id
        a.spot = best.sp
        a.spotIndex = best.sp.spotIndex
        return PathTo(w, n, a, best.sp.access[0], best.sp.access[1])
    end if
    o = ObjectById(w.lot, a.obj)
    if o = invalid then return false
    d = cfg.acts[a.act]
    if d = invalid then return false
    if IsOn(d, "fireOnly") and not o.fire then return false
    if IsOn(d, "brokenOnly") and not o.broken then return false
    if o.fire and not IsOn(d, "fireOnly") then return false
    if o.broken and not IsOn(d, "brokenOnly") then return false
    ' a fridge's "cook" goes to the stove
    if a.act = "cook_meal" and not HasTag(w, o, "stove") then
        st = FindObjectByTag(w, "stove", n)
        if st = invalid then return false
        o = st
        a.obj = st.id
    end if
    sp = SpotFor(w, n, o, a.act)
    if sp = invalid then return false
    if d.cost <> invalid then
        if w.household.funds < d.cost then return false
        w.household.funds = w.household.funds - d.cost
    end if
    a.spot = sp
    a.spotIndex = sp.spotIndex
    if sp.seatObj <> invalid then a.seatObj = sp.seatObj
    return PathTo(w, n, a, sp.access[0], sp.access[1])
end function

function PathTo(w as Object, n as Object, a as Object, tx as Integer, tz as Integer) as Boolean
    p = FindPath(w.lot, Int(n.x), Int(n.z), tx, tz, w.cfg.walk.maxPath)
    if p = invalid then return false
    n.path = p
    n.attach = ""
    n.privacy = false
    a.phase = "walk"
    return true
end function

' Move along n.path; returns true once the last tile is reached.
function WalkAlong(w as Object, n as Object, dt as Float) as Boolean
    stepLen = w.cfg.walk.tilesPerMinute * dt
    while stepLen > 0
        if n.path.Count() = 0 then
            n.anim = "idle"
            return true
        end if
        nx = n.path[0][0] + 0.5
        nz = n.path[0][1] + 0.5
        dx = nx - n.x
        dz = nz - n.z
        dist = Abs(dx) + Abs(dz)
        if dist > 0.001 then n.facing = FacingOf(dx, dz)
        if dist <= stepLen then
            n.x = nx
            n.z = nz
            n.path.Shift()
            stepLen = stepLen - dist
            w.stats.walked = w.stats.walked + 1
        else
            ' move along the axis with the larger gap first (tile paths are axis aligned)
            if Abs(dx) > 0.001 then
                n.x = n.x + Sgn(dx) * stepLen
                if Abs(nx - n.x) < 0.001 then n.x = nx
            else
                n.z = n.z + Sgn(dz) * stepLen
            end if
            stepLen = 0
        end if
    end while
    n.anim = "walk"
    return n.path.Count() = 0 and Abs(n.x - (Int(n.x) + 0.5)) < 0.01 and Abs(n.z - (Int(n.z) + 0.5)) < 0.01
end function

function FacingOf(dx as Float, dz as Float) as Integer
    if Abs(dx) > Abs(dz) then
        if dx > 0 then return 1
        return 3
    end if
    if dz > 0 then return 0
    return 2
end function

sub Arrive(w as Object, n as Object, a as Object)
    cfg = w.cfg
    if a.act = "go_to_work" then
        lv = JobLevel(w, n)
        n.away = { until: Int(w.t / 1440) * 1440 + lv.end }
        n.visible = false
        n.workedDay = Day(w)
        n.action = invalid
        n.path = []
        n.anim = "idle"
        Notify(w, n.first + " left for work.", "job")
        return
    end if
    if a.act = "walk_here" or a.act = "wander" then
        n.action = invalid
        return
    end if
    if a.act = "social" then
        StartSocial(w, n, a)
        return
    end if
    if a.act = "eat" and a.spot = invalid then
        a.phase = "do"
        return
    end if
    sp = a.spot
    o = ObjectById(w.lot, a.obj)
    if o = invalid then
        StopAction(w, n)
        return
    end if
    if a.act = "eat" then
        d = cfg.acts.eat
    else
        d = cfg.acts[a.act]
    end if
    if sp.inside then
        n.x = sp.x
        n.z = sp.z
        n.attach = o.id
        if a.seatObj <> invalid then n.attach = a.seatObj
    end if
    n.facing = sp.face
    if sp.posture = "lie" then n.facing = sp.face
    n.privacy = IsOn(d, "privacy")
    a.phase = "do"
    a.dur = d.minutes
    a.anim = d.anim
    if sp.posture = "sit" and d.anim = "idle" then a.anim = "sit"
    if a.act = "watch_tv" and sp.posture = "stand" then a.anim = "idle"
    a.gains = d.gains
    a.until = ""
    if d.until <> invalid then a.until = d.until
    a.sleep = IsOn(d, "sleep")
    if IsOn(d, "screen") then o.on = true
    o.user = n.id
    if IsOn(d, "fire") then
        a.fireAt = -1
        if Rand(w) < cfg.cooking.fireChance - n.skill.cooking * 0.01 then a.fireAt = d.minutes * cfg.cooking.fireMinute
    end if
end sub

sub DoAction(w as Object, n as Object, a as Object, dt as Float)
    cfg = w.cfg
    if a.act = "social" or a.act = "social_recv" then
        DoSocial(w, n, a, dt)
        return
    end if
    n.anim = a.anim
    a.minutes = a.minutes + dt
    if a.gains <> invalid then
        for each k in a.gains
            n.needs[k] = Clamp(n.needs[k] + a.gains[k] * dt, 0, 100)
        end for
    end if
    sitting = a.anim = "sit" or a.anim = "eat" or a.anim = "type"
    if sitting then
        o = ObjectById(w.lot, n.attach)
        bonus = 0
        if o <> invalid then bonus = w.cat[o.item].comfort / 10.0
        n.needs.comfort = Clamp(n.needs.comfort + (cfg.needs.sitComfort + bonus) * dt, 0, 100)
    end if
    if a.fireAt <> invalid then
        if a.fireAt >= 0 and a.minutes >= a.fireAt then
            o = ObjectById(w.lot, a.obj)
            StartFire(w, o, n)
            return
        end if
    end if
    done = a.minutes >= a.dur
    if a.until <> invalid then
        if a.until <> "" then
            if n.needs[a.until] >= 99 and a.minutes > 1 then done = true
        end if
    end if
    if done then FinishAction(w, n, a)
end sub

sub FinishAction(w as Object, n as Object, a as Object)
    cfg = w.cfg
    w.stats.actions = w.stats.actions + 1
    d = cfg.acts[a.act]
    o = ObjectById(w.lot, a.obj)
    if a.act = "pass_out" then
        n.action = invalid
        n.anim = "idle"
        return
    end if
    if d <> invalid then
        if d.mood <> invalid and a.act <> "cook_meal" then AddMoodlet(w, n, d.mood)
        if a.act = "cook_meal" then
            w.stats.cooked = w.stats.cooked + 1
            n.skill.cooking = n.skill.cooking + 0.5
            if n.skill.cooking > 10 then n.skill.cooking = 10
            AddMoodlet(w, n, "good_meal")
        end if
        if IsOn(d, "job") and n.job = invalid then
            n.job = { career: "helpdesk", level: 0, perf: 0 }
            Notify(w, n.first + " got a job: " + JobLevel(w, n).title + "!", "job")
        end if
        if a.act = "put_out_fire" and o <> invalid then
            o.fire = false
            o.broken = true
            Notify(w, n.first + " put out the fire. The stove needs a repair.", "warn")
        end if
        if a.act = "repair" and o <> invalid then
            o.broken = false
            Notify(w, n.first + " fixed the " + w.cat[o.item].name + ".", "info")
        end if
        ' wear and tear
        if o <> invalid and w.cat[o.item].breaks and not IsOn(d, "brokenOnly") and not IsOn(d, "fireOnly") then
            if Rand(w) < cfg.breakdown.chancePerUse then
                o.broken = true
                Notify(w, "The " + w.cat[o.item].name + " broke.", "warn")
            end if
        end if
        if d.chain <> invalid then
            StopAction(w, n)
            n.queue.Unshift({ act: d.chain, user: a.user, phase: "new", minutes: 0, obj: "", target: "" })
            return
        end if
    end if
    StopAction(w, n)
end sub

' ---------------------------------------------------------------- fire

sub StartFire(w as Object, o as Object, cook as Object)
    if o = invalid then return
    o.fire = true
    o.fireAt = w.t
    w.stats.fires = w.stats.fires + 1
    Notify(w, "Fire! The " + w.cat[o.item].name + " is burning!", "fire")
    for each n in w.neighbors
        if n.away = invalid then
            d = Abs(n.x - o.x) + Abs(n.z - o.z)
            if d <= w.cfg.cooking.panicRadius or n.id = cook.id then
                if n.action <> invalid then
                    if n.action.act <> "pass_out" then StopAction(w, n)
                end if
                n.queue.Clear()
                AddMoodlet(w, n, "fire_scare")
                n.idle = w.cfg.autonomy.idleMinutes
            end if
        end if
    end for
end sub

sub UpdateFires(w as Object)
    for each o in w.lot.objects
        if o.fire and w.t - o.fireAt >= w.cfg.cooking.burnOutMinutes then
            o.fire = false
            o.broken = true
            w.household.funds = w.household.funds - w.cfg.cooking.crewFee
            Notify(w, "The fire crew put out the fire. Fee: $" + w.cfg.cooking.crewFee.ToStr(), "warn")
        end if
    end for
end sub

' ---------------------------------------------------------------- socials

function SocialsFor(w as Object, n as Object, m as Object) as Object
    out = []
    r = Rel(w, n.id, m.id)
    for each id in ["chat", "joke", "hug", "kiss"]
        s = w.cfg.socials[id]
        why = ""
        if r.friend < s.needFriend then why = "Not close enough"
        if r.romance < s.needRomance then why = "Not romantic enough"
        if m.away <> invalid then why = m.first + " is out"
        out.Push({ act: id, label: s.label, disabled: why })
    end for
    return out
end function

' Can m stop to talk? (not away, not in the shower, asleep or passed out)
function Available(w as Object, m as Object) as Boolean
    if m.away <> invalid or not m.visible then return false
    if m.action = invalid then return true
    a = m.action
    if a.act = "pass_out" or a.act = "go_to_work" or a.act = "social" or a.act = "social_recv" then return false
    if a.phase = "do" and (IsOn(a, "sleep") or m.privacy) then return false
    return true
end function

sub StartSocial(w as Object, n as Object, a as Object)
    m = NeighborById(w, a.target)
    if m = invalid or not Available(w, m) then
        Notify(w, m.first + " is busy right now.", "info")
        StopAction(w, n)
        return
    end if
    if m.action <> invalid then
        if m.action.user then
            saved = m.action
            saved.phase = "new"
            m.queue.Unshift(saved)
        end if
        StopAction(w, m)
    end if
    s = w.cfg.socials[a.social]
    a.phase = "do"
    a.dur = s.minutes
    a.minutes = 0
    n.facing = FacingOf(m.x - n.x, m.z - n.z)
    m.facing = FacingOf(n.x - m.x, n.z - m.z)
    m.action = { act: "social_recv", user: false, phase: "do", minutes: 0, dur: s.minutes, target: n.id, social: a.social, obj: "" }
    m.path = []
end sub

sub DoSocial(w as Object, n as Object, a as Object, dt as Float)
    s = w.cfg.socials[a.social]
    a.minutes = a.minutes + dt
    n.anim = s.anim
    if s.anim = "talk" and Int(a.minutes * 2) mod 3 = 2 then n.anim = "idle"
    n.needs.social = Clamp(n.needs.social + s.social * dt, 0, 100)
    n.needs.fun = Clamp(n.needs.fun + s.fun * dt, 0, 100)
    if a.minutes >= a.dur and a.act = "social" then
        m = NeighborById(w, a.target)
        r = Rel(w, n.id, m.id)
        chance = s.base + r.friend * w.cfg.socials.friendMood + m.mood * w.cfg.socials.moodWeight
        w.stats.socials = w.stats.socials + 1
        if Rand(w) < chance then
            r.friend = Clamp(r.friend + s.friend, -100, 100)
            r.romance = Clamp(r.romance + s.romance, -100, 100)
            if s.mood <> invalid then
                AddMoodlet(w, n, s.mood)
                AddMoodlet(w, m, s.mood)
            end if
            kind = "bubble"
            if a.social = "hug" or a.social = "kiss" then kind = "heart"
            if a.social = "joke" then kind = "spark"
            w.fx.Push({ kind: kind, who: n.id, left: 20 })
            w.fx.Push({ kind: kind, who: m.id, left: 20 })
        else
            r.friend = Clamp(r.friend + w.cfg.socials.failFriend, -100, 100)
            r.romance = Clamp(r.romance + w.cfg.socials.failRomance, -100, 100)
            AddMoodlet(w, n, "rejected")
            Notify(w, m.first + " wasn't in the mood for that.", "info")
        end if
        if m.action <> invalid and m.action.act = "social_recv" then
            m.action = invalid
            m.anim = "idle"
        end if
        StopAction(w, n)
    else if a.act = "social_recv" and a.minutes > a.dur + 2 then
        n.action = invalid
    end if
end sub

sub EndSocialPartner(w as Object, n as Object)
    m = NeighborById(w, n.action.target)
    if m <> invalid and m.action <> invalid then
        if m.action.target = n.id then
            m.action = invalid
            m.anim = "idle"
        end if
    end if
end sub

sub ComeHome(w as Object, n as Object)
    cfg = w.cfg
    n.away = invalid
    n.visible = true
    n.x = w.lot.curb.x + 0.5
    n.z = w.lot.curb.z + 0.5
    n.facing = 2
    lv = JobLevel(w, n)
    w.household.funds = w.household.funds + lv.pay
    w.stats.paid = w.stats.paid + lv.pay
    n.job.perf = n.job.perf + cfg.job.perfPerDay + n.mood / 5
    AddMoodlet(w, n, "payday")
    Notify(w, n.first + " is home from work. Earned $" + lv.pay.ToStr() + ".", "money")
    levels = cfg.job.careers[n.job.career].levels
    if n.job.perf >= cfg.job.promoteAt and n.job.level < levels.Count() - 1 then
        n.job.level = n.job.level + 1
        n.job.perf = 0
        w.stats.promotions = w.stats.promotions + 1
        AddMoodlet(w, n, "promoted")
        Notify(w, n.first + " was promoted to " + levels[n.job.level].title + "!", "job")
    end if
    n.idle = 0
end sub

' ---------------------------------------------------------------- free will

' Score every object interaction and social for n, pick one of the best few (weighted, from the seed).
sub Autonomy(w as Object, n as Object)
    cfg = w.cfg
    ac = cfg.autonomy
    cands = []
    for each o in w.lot.objects
        acts = ActsFor(w, o)
        for each act in acts
            d = cfg.acts[act]
            if not IsOn(d, "noAuto") then
                score = 0.0
                if act = "put_out_fire" then
                    score = ac.fireAd
                else if act = "repair" then
                    score = ac.repairAd
                else
                    ads = w.cat[o.item].ads
                    for each k in d.gains
                        if d.gains[k] > 0 then
                            ad = ads[k]
                            if ad = invalid then ad = d.gains[k] * d.minutes * 0.5
                            room = 100 - n.needs[k]
                            if ad > room then ad = room
                            score = score + ad * Urgency(w, n.needs[k])
                        end if
                    end for
                end if
                if IsOn(d, "sleep") then
                    m = MinuteOfDay(w)
                    if m >= ac.nightFrom or m < ac.nightTo then
                        score = score * ac.sleepNight
                    else
                        score = score * ac.sleepDay
                    end if
                end if
                if score > 0 then
                    dist = Abs(o.x + 0.5 - n.x) + Abs(o.z + 0.5 - n.z)
                    score = score / (1 + dist * ac.distPenalty)
                    if act = n.lastAuto then score = score * 0.7
                    if score >= ac.minScore then cands.Push({ score: score, act: act, obj: o.id })
                end if
            end if
        end for
    end for
    if n.needs.social < ac.socialBelow then
        for each m in w.neighbors
            if m.id <> n.id and Available(w, m) then
                r = Rel(w, n.id, m.id)
                kind = "chat"
                if Rand(w) < 0.35 then kind = "joke"
                if r.friend >= cfg.socials.hug.needFriend and Rand(w) < 0.25 then kind = "hug"
                if r.romance >= cfg.socials.kiss.needRomance and Rand(w) < 0.2 then kind = "kiss"
                sc = ac.socialAd * Urgency(w, n.needs.social)
                if sc >= ac.minScore then cands.Push({ score: sc, act: "social", social: kind, target: m.id })
            end if
        end for
    end if
    ' best few, weighted
    SortByScore(cands)
    k = cands.Count()
    if k > ac.topN then k = ac.topN
    tries = 0
    while k > 0 and tries < 3
        total = 0.0
        for i = 0 to k - 1
            total = total + cands[i].score
        end for
        r = Rand(w) * total
        pick = 0
        for i = 0 to k - 1
            r = r - cands[i].score
            if r <= 0 then
                pick = i
                exit for
            end if
        end for
        c = cands[pick]
        a = { act: c.act, user: false, phase: "new", minutes: 0, obj: "", target: "" }
        if c.obj <> invalid then a.obj = c.obj
        if c.target <> invalid then
            a.target = c.target
            a.social = c.social
        end if
        n.action = a
        if BeginAction(w, n, a) then
            n.lastAuto = c.act
            w.stats.autos = w.stats.autos + 1
            return
        end if
        n.action = invalid
        cands.Delete(pick)
        k = k - 1
        tries = tries + 1
    end while
    ' nothing worth doing: wander a little
    for t = 1 to 4
        tx = Int(n.x) + Int(Rand(w) * 7) - 3
        tz = Int(n.z) + Int(Rand(w) * 7) - 3
        if Walkable(w.lot, tx, tz) and w.lot.house[tz * w.lot.w + tx] then
            a = { act: "wander", user: false, phase: "new", minutes: 0, gx: tx, gz: tz, obj: "", target: "" }
            n.action = a
            if BeginAction(w, n, a) then return
            n.action = invalid
        end if
    end for
end sub

function Urgency(w as Object, v as Float) as Float
    ac = w.cfg.autonomy
    x = (100 - v) / 100.0
    if x <= 0 then return 0
    return (x ^ ac.curve) * ac.urgencyMult
end function

' Highest score first (insertion sort; lists are short).
sub SortByScore(a as Object)
    for i = 1 to a.Count() - 1
        v = a[i]
        j = i - 1
        while j >= 0
            if a[j].score >= v.score then exit while
            a[j + 1] = a[j]
            j = j - 1
        end while
        a[j + 1] = v
    end for
end sub

' Player-facing list for the action menu: [{ label, act, disabled, social? }]
function MenuFor(w as Object, n as Object, target as Object) as Object
    out = []
    if target.kind = "object" then
        o = ObjectById(w.lot, target.id)
        for each act in ActsFor(w, o)
            out.Push({ label: w.cfg.acts[act].label, act: act, disabled: ActBlocked(w, n, o, act) })
        end for
    else if target.kind = "neighbor" then
        m = NeighborById(w, target.id)
        for each s in SocialsFor(w, n, m)
            out.Push({ label: s.label, act: "social", social: s.act, disabled: s.disabled })
        end for
    else
        out.Push({ label: "Walk Here", act: "walk_here", disabled: "" })
    end if
    return out
end function

' Give an order from a menu entry.
sub OrderFromMenu(w as Object, n as Object, entry as Object, target as Object)
    if entry.act = "social" then
        a = { act: "social", social: entry.social, user: true, phase: "new", minutes: 0, obj: "", target: target.id }
        if n.action <> invalid and not n.action.user and n.action.act <> "pass_out" then StopAction(w, n)
        if n.action = invalid then
            n.action = a
        else
            n.queue.Push(a)
        end if
        return
    end if
    Enqueue(w, n, entry.act, target)
end sub

' Label for an action (HUD queue).
function ActionLabel(w as Object, a as Object) as String
    if a.act = "social" then return w.cfg.socials[a.social].label
    if a.act = "social_recv" then return "Talking"
    if a.act = "go_to_work" then return "Off to Work"
    if a.act = "walk_here" then return "Walk Here"
    if a.act = "wander" then return "Stroll"
    if a.act = "pass_out" then return "Passed Out"
    d = w.cfg.acts[a.act]
    if d <> invalid then return d.label
    return a.act
end function

' True only when aa[key] is the boolean true (Roku errors when invalid is compared with a boolean).
function IsOn(aa as Object, key as String) as Boolean
    v = aa[key]
    if v = invalid then return false
    if type(v) <> "Boolean" and type(v) <> "roBoolean" then return false
    return v
end function

' Where the carpool car is right now ({ x, z, rot } in lot coordinates, rot 0 = heading east), or invalid.
' It is worked out from the clock, so it needs no state: it drives in before the shift, waits at the curb, drives
' off, and does the same to bring the neighbor home.
function CarPos(w as Object) as Dynamic
    cfg = w.cfg
    if not cfg.job.days[Weekday(w)] then return invalid
    m = MinuteOfDay(w)
    drive = cfg.car.driveMinutes
    far = cfg.car.distance
    cx = w.lot.curb.x + 0.5
    cz = w.lot.d - 1.0
    for each n in w.neighbors
        if n.job <> invalid then
            lv = JobLevel(w, n)
            windows = [[lv.start - cfg.job.carpoolLead, lv.start - cfg.job.leaveBy], [lv.end, lv.end + cfg.car.dropMinutes]]
            for each win in windows
                a = win[0]
                b = win[1]
                if m >= a - drive and m < a then return { x: cx - (a - m) / drive * far, z: cz, rot: 0 }
                if m >= a and m < b then return { x: cx, z: cz, rot: 0 }
                if m >= b and m < b + drive then return { x: cx + (m - b) / drive * far, z: cz, rot: 0 }
            end for
        end if
    end for
    return invalid
end function
