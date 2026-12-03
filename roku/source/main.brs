' Neighborhood Lite for Roku: entry point and frame loop. roScreen + Draw2D, double-buffered at 1280x720.
' Deep links: autotest=1 runs a scripted session with a fixed timestep (no real time), prints a summary and exits;
' shots=1 prints staged frames as base64 PNGs ("SHOT name data"), which scripts/shots.mjs saves.
' Loop structure adapted from kart_roku source/main.brs (source commit 235f725).
sub Main(args as Dynamic)
    cfg = GameConfig()
    errs = ValidateConfig(cfg)
    if errs.Count() > 0 then
        for each e in errs
            print "CONFIG ERROR: " + e
        end for
        return
    end if
    screen = CreateObject("roScreen", true, cfg.screen.w, cfg.screen.h)
    screen.SetAlphaEnable(true)
    port = CreateObject("roMessagePort")
    screen.SetMessagePort(port)
    if type(args) = "roAssociativeArray" then
        if args.shots <> invalid then
            RunShots(screen)
            return
        end if
        if args.autotest <> invalid then
            RunAutotest(screen, false)
            return
        end if
    end if
    DrawLoading(screen, cfg)
    seed = CreateObject("roDateTime").AsSeconds() mod 100000 + 1
    w = NewWorld(cfg, seed)
    r = NewRenderer(cfg, screen)
    ui = NewUI(cfg)
    StartView(r, w, ui)
    clock = CreateObject("roTimespan")
    while true
        msg = port.GetMessage()
        while msg <> invalid
            if type(msg) = "roUniversalControlEvent" then
                if HandleKey(r, w, ui, msg.GetInt()) = "exit" then return
            end if
            msg = port.GetMessage()
        end while
        dt = clock.TotalMilliseconds() / 1000.0
        clock.Mark()
        Frame(r, w, ui, dt)
        screen.SwapBuffers()
    end while
end sub

sub DrawLoading(screen as Object, cfg as Object)
    f = CreateObject("roFontRegistry").GetDefaultFont(40, true, false)
    screen.Clear(&hF3EBDDFF)
    t = cfg.title
    screen.DrawText(t, 640 - f.GetOneLineWidth(t, 1000) / 2, 320, &h2D3440FF, f)
    screen.SwapBuffers()
end sub

sub StartView(r as Object, w as Object, ui as Object)
    n = w.neighbors[w.sel]
    CursorTo(r, ui, w.lot, n.x, n.z)
    r.camX = ui.curX
    r.camY = ui.curY
end sub

' One frame: input glide, the sim (scaled by the speed), the camera, then the picture.
sub Frame(r as Object, w as Object, ui as Object, dt as Float)
    cfg = w.cfg
    if dt > cfg.time.maxDt then dt = cfg.time.maxDt
    if dt > 0 then ui.fps = ui.fps * 0.9 + (1 / dt) * 0.1
    r.clock = r.clock + dt
    UpdateHeld(r, w, ui, dt)
    if ui.mode = "live" or ui.mode = "menu" then
        StepWorld(w, dt * cfg.time.speeds[w.speed])
        ' follow the selected neighbor home if they vanish (work) and come back
        if not w.neighbors[w.sel].visible then SwitchNeighbor(r, w, ui)
    end if
    FollowCamera(r, ui, w.lot, dt)
    DrawWorld(r, w, ui)
    if ui.mode = "buy" or ui.mode = "place" or ui.mode = "pick" or (ui.mode = "menu" and ui.prevMode = "pick") then
        DrawBuy(r, w, ui)
    else
        DrawHUD(r, w, ui)
    end if
    DrawMenu(r, w, ui)
    AgeToasts(ui, dt)
end sub

' ---------------------------------------------------------------- the scripted run (tests and screenshots)

' Presses keys on a schedule, 30 frames per real second at sim speed 3, and checks that the game holds together:
' menus, orders, view rotation, walls, buying, selling, switching neighbors, and a day of free will.
sub RunAutotest(screen as Object, shots as Boolean)
    cfg = GameConfig()
    w = NewWorld(cfg, 42)
    r = NewRenderer(cfg, screen)
    ui = NewUI(cfg)
    StartView(r, w, ui)
    k = Keys()
    stats = { views: 0, menus: 0, orders: 0, bought: 0, sold: 0, switched: 0, frames: 0 }
    ' 1. walk the cursor to the fridge and order a snack from the menu
    fr = invalid
    for each o in w.lot.objects
        if o.item = "fridge_basic" then fr = o
    end for
    CursorTo(r, ui, w.lot, fr.x + 0.5, fr.z + 0.5)
    AutoFrames(r, w, ui, 20, stats)
    HandleKey(r, w, ui, k.ok)
    if ui.mode = "menu" then stats.menus = stats.menus + 1
    AutoFrames(r, w, ui, 5, stats)
    if shots then Shot(screen, "menu_fridge")
    HandleKey(r, w, ui, k.ok)
    n = w.neighbors[0]
    if n.action <> invalid then
        if n.action.act = "grab_snack" then stats.orders = stats.orders + 1
    end if
    ' 2. let it play at speed 3, turn the view all the way round
    w.speed = 3
    for i = 1 to 4
        AutoFrames(r, w, ui, 45, stats)
        HandleKey(r, w, ui, k.fwd)
        stats.views = stats.views + 1
        if shots then Shot(screen, "view_" + r.view.ToStr())
    end for
    ' 3. press D-pad keys (tap and hold) and switch neighbor
    HandleKey(r, w, ui, k.right)
    AutoFrames(r, w, ui, 15, stats)
    HandleKey(r, w, ui, k.right + 100)
    HandleKey(r, w, ui, k.replay)
    if w.sel = 1 then stats.switched = 1
    ' 4. a social from Theo to Rosa through the menu
    rosa = w.neighbors[0]
    if rosa.visible then
        CursorTo(r, ui, w.lot, rosa.x, rosa.z)
        ui.curY = ui.curY - 40
        HandleKey(r, w, ui, k.ok)
        if ui.mode = "menu" then
            stats.menus = stats.menus + 1
            HandleKey(r, w, ui, k.ok)
            stats.orders = stats.orders + 1
        end if
    end if
    AutoFrames(r, w, ui, 60, stats)
    ' 5. options: walls down, free will toggle, then buy a plant and sell it again
    HandleKey(r, w, ui, k.info)
    if shots then
        AutoFrames(r, w, ui, 1, stats)
        Shot(screen, "options")
    end if
    HandleKey(r, w, ui, k.down)
    HandleKey(r, w, ui, k.down)
    HandleKey(r, w, ui, k.ok)
    walls = r.cfg.walls.mode
    HandleKey(r, w, ui, k.back)
    HandleKey(r, w, ui, k.info)
    HandleKey(r, w, ui, k.ok)
    funds = w.household.funds
    count = w.lot.objects.Count()
    list = BuyEntries(w)
    for i = 0 to list.Count() - 1
        if list[i].id = "plant_floor" then ui.buyIndex = i
    end for
    HandleKey(r, w, ui, k.ok)
    CursorTo(r, ui, w.lot, 7.5, 7.5)
    UpdateGhost(r, w, ui)
    HandleKey(r, w, ui, k.play)
    AutoFrames(r, w, ui, 3, stats)
    if shots then Shot(screen, "buy_place")
    HandleKey(r, w, ui, k.ok)
    if w.lot.objects.Count() = count + 1 and w.household.funds < funds then stats.bought = 1
    ui.buyIndex = 0
    HandleKey(r, w, ui, k.ok)
    HandleKey(r, w, ui, k.ok)
    if ui.mode = "menu" then
        HandleKey(r, w, ui, k.down)
        HandleKey(r, w, ui, k.ok)
    end if
    if w.lot.objects.Count() = count then stats.sold = 1
    HandleKey(r, w, ui, k.back)
    HandleKey(r, w, ui, k.back)
    r.cfg.walls.mode = "cutaway"
    ' 6. a long stretch of free will at speed 3 (drawn every frame)
    w.speed = 3
    AutoFrames(r, w, ui, 900, stats)
    if shots then
        StageShots(screen, r, w, ui)
    end if
    ' measure the frame cost of a busy view
    t = CreateObject("roTimespan")
    for i = 1 to 30
        DrawWorld(r, w, ui)
        DrawHUD(r, w, ui)
        screen.SwapBuffers()
    end for
    ms = t.TotalMilliseconds() / 30
    print "AUTOTEST frames=" + stats.frames.ToStr() + " menus=" + stats.menus.ToStr() + " orders=" + stats.orders.ToStr() + " views=" + stats.views.ToStr() + " switched=" + stats.switched.ToStr() + " walls=" + walls + " bought=" + stats.bought.ToStr() + " sold=" + stats.sold.ToStr() + " autos=" + w.stats.autos.ToStr() + " actions=" + w.stats.actions.ToStr() + " socials=" + w.stats.socials.ToStr() + " day=" + Day(w).ToStr() + " drawms=" + Int(ms).ToStr()
    print "AUTOTEST OK"
end sub

sub AutoFrames(r as Object, w as Object, ui as Object, n as Integer, stats as Object)
    for i = 1 to n
        Frame(r, w, ui, 1 / 30)
        r.screen.SwapBuffers()
        stats.frames = stats.frames + 1
    end for
end sub

' brs-cli's GetPng reads the front buffer, so show the frame first.
sub Shot(screen as Object, name as String)
    screen.SwapBuffers()
    print "SHOT " + name + " " + screen.GetPng(0, 0, 1280, 720).ToBase64String()
end sub

sub RunShots(screen as Object)
    cfg = GameConfig()
    w = NewWorld(cfg, 42)
    r = NewRenderer(cfg, screen)
    ui = NewUI(cfg)
    StartView(r, w, ui)
    w.speed = 3
    AutoFrames(r, w, ui, 30, { frames: 0 })
    Shot(screen, "start")
    HandleKey(r, w, ui, Keys().info)
    Frame(r, w, ui, 0.03)
    Shot(screen, "options")
    CloseMenu(ui)
    StageShots(screen, r, w, ui)
end sub

' Staged frames for the README and for checking the look: each view, walls up and down, a fire, the night.
sub StageShots(screen as Object, r as Object, w as Object, ui as Object)
    k = Keys()
    w.speed = 1
    ui.mode = "live"
    ui.menu = invalid
    for each n in w.neighbors
        n.away = invalid
        n.visible = true
    end for
    ' Rosa cooks, Theo on the sofa watching TV
    rosa = w.neighbors[0]
    theo = w.neighbors[1]
    StopAction(w, rosa)
    StopAction(w, theo)
    rosa.queue.Clear()
    theo.queue.Clear()
    st = invalid
    tv = invalid
    for each o in w.lot.objects
        if o.item = "stove_basic" then st = o
        if o.item = "tv_flat" then tv = o
        o.fire = false
        o.broken = false
    end for
    rosa.x = 12.5
    rosa.z = 4.5
    theo.x = 6.5
    theo.z = 8.5
    w.autonomy = false
    Enqueue(w, rosa, "cook_meal", { kind: "object", id: st.id })
    Enqueue(w, theo, "watch_tv", { kind: "object", id: tv.id })
    StepWorld(w, 8)
    w.sel = 1
    CursorTo(r, ui, w.lot, 7.5, 6.5)
    for v = 0 to 3
        r.view = v
        r.dirty = true
        CursorTo(r, ui, w.lot, 7.5, 6.5)
        r.camX = ui.curX
        r.camY = ui.curY
        Frame(r, w, ui, 0.05)
        Shot(screen, "home_view" + v.ToStr())
    end for
    r.view = 0
    r.dirty = true
    CursorTo(r, ui, w.lot, 7.5, 6.5)
    r.camX = ui.curX
    r.camY = ui.curY
    ' a clean frame (no HUD, no cursor) for the channel icon and splash
    ui.mode = "shot"
    DrawWorld(r, w, ui)
    Shot(screen, "clean")
    ui.mode = "live"
    r.cfg.walls.mode = "up"
    Frame(r, w, ui, 0.05)
    Shot(screen, "walls_up")
    r.cfg.walls.mode = "cutaway"
    StartFire(w, st, rosa)
    Frame(r, w, ui, 0.05)
    Shot(screen, "fire")
    st.fire = false
    ' a kiss on the sofa side
    StopAction(w, rosa)
    StopAction(w, theo)
    rosa.x = 5.5
    rosa.z = 8.5
    theo.x = 6.5
    theo.z = 8.5
    OrderFromMenu(w, rosa, { act: "social", social: "kiss" }, { kind: "neighbor", id: theo.id })
    StepWorld(w, 2.5)
    w.fx.Push({ kind: "heart", who: rosa.id, left: 20 })
    w.sel = 0
    CursorTo(r, ui, w.lot, 6.5, 8.5)
    Frame(r, w, ui, 0.05)
    Shot(screen, "social")
    ' buy mode
    ui.mode = "buy"
    ui.buyIndex = 4
    Frame(r, w, ui, 0.05)
    Shot(screen, "buy_list")
    ui.mode = "live"
    ' the bedroom at night, Rosa asleep
    StopAction(w, rosa)
    bed = invalid
    for each o in w.lot.objects
        if o.item = "bed_double" then bed = o
    end for
    rosa.needs.energy = 20
    Enqueue(w, rosa, "sleep", { kind: "object", id: bed.id })
    StepWorld(w, 20)
    CursorTo(r, ui, w.lot, 4.5, 4.5)
    r.camX = ui.curX
    r.camY = ui.curY
    Frame(r, w, ui, 0.05)
    Shot(screen, "bedroom")
end sub
