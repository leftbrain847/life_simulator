' HUD, menus, buy mode and remote input. Our own look: warm cream cards with soft rounded corners, a teal accent
' and plain words (no icons borrowed from anywhere).

function Keys() as Object
    return { back: 0, up: 2, down: 3, left: 4, right: 5, ok: 6, replay: 7, rew: 8, fwd: 9, info: 10, play: 13 }
end function

function NewUI(cfg as Object) as Object
    return { mode: "live", curX: 0.0, curY: 0.0, held: invalid, heldT: 0.0, menu: invalid, toasts: [], seen: 0, fps: 0.0, showFps: cfg.fpsShown, buyIndex: 0, buyTop: 0, ghost: invalid, moving: invalid, quit: false, lastSpeed: 1, toastT: 0.0 }
end function

' Put the cursor on a lot point.
sub CursorTo(r as Object, ui as Object, lot as Object, x as Float, z as Float)
    v = ToView(lot, r.view, x, z)
    ui.curX = IsoX(r, v[0], v[1])
    ui.curY = IsoY(r, v[0], v[1])
end sub

' ---------------------------------------------------------------- panels

' A rounded panel from the 48x48 white "ui_panel" sprite, 9-sliced and cached per size and colour.
function Panel(r as Object, w as Integer, h as Integer, color as Integer) as Object
    if r.panels = invalid then r.panels = {}
    key = w.ToStr() + "x" + h.ToStr() + "c" + color.ToStr()
    p = r.panels[key]
    if p <> invalid then return p
    s = Spr(r, "ui_panel")
    t = r.table["ui_panel"]
    bmp = r.pages[t[0]]
    c = 16
    p = CreateObject("roBitmap", { width: w, height: h, AlphaEnable: true })
    p.Clear(0)
    xs = [0, c, w - c]
    ys = [0, c, h - c]
    ws = [c, w - 2 * c, c]
    hs = [c, h - 2 * c, c]
    for i = 0 to 2
        for j = 0 to 2
            reg = CreateObject("roRegion", bmp, t[1] + i * c, t[2] + j * c, c, c)
            if ws[i] > 0 and hs[j] > 0 then p.DrawScaledObject(xs[i], ys[j], ws[i] / c, hs[j] / c, reg, color)
        end for
    end for
    p.Finish()
    r.panels[key] = p
    return p
end function

sub DrawPanel(r as Object, x as Integer, y as Integer, w as Integer, h as Integer, color as Integer)
    r.screen.DrawObject(x, y, Panel(r, w, h, color))
end sub

function Money(v as Integer) as String
    s = Abs(v).ToStr()
    out = ""
    while Len(s) > 3
        out = "," + Right(s, 3) + out
        s = Left(s, Len(s) - 3)
    end while
    out = "$" + s + out
    if v < 0 then out = "-" + out
    return out
end function

' ---------------------------------------------------------------- the HUD

sub DrawHUD(r as Object, w as Object, ui as Object)
    cfg = w.cfg
    h = cfg.hud
    sc = r.screen
    f = r.fonts
    ' clock card
    DrawPanel(r, 48, 26, 312, 76, h.panel)
    sc.DrawText(cfg.time.days[Weekday(w)] + "  " + ClockText(w), 66, 34, h.ink, f.l)
    sc.DrawText("Day " + Day(w).ToStr(), 66, 70, h.inkSoft, f.s)
    for i = 0 to 3
        col = h.barBg
        if w.speed = i then col = h.accent
        if ui.mode <> "live" and ui.mode <> "menu" and i = 0 then col = h.gold
        sc.DrawRect(190 + i * 42, 70, 38, 22, col)
        lab = ["II", "1x", "2x", "3x"][i]
        tc = h.inkSoft
        if w.speed = i then tc = &hFFFFFFFF
        sc.DrawText(lab, 209 + i * 42 - f.s.GetOneLineWidth(lab, 50) / 2, 69, tc, f.s)
    end for
    ' funds card
    DrawPanel(r, 1012, 26, 220, 76, h.panel)
    m = Money(Int(w.household.funds))
    col = h.ink
    if w.household.funds < 0 then col = h.barLow
    sc.DrawText(m, 1214 - f.l.GetOneLineWidth(m, 300), 34, col, f.l)
    hn = "The " + w.household.name + "s"
    sc.DrawText(hn, 1214 - f.s.GetOneLineWidth(hn, 300), 70, h.inkSoft, f.s)
    if ui.mode = "live" or ui.mode = "menu" then DrawNeighborCard(r, w, ui)
    DrawToasts(r, w, ui)
    if ui.mode = "live" then
        hint = "OK act    Play speed    Rew/FF turn    Replay switch    * options"
        DrawPanel(r, 1232 - f.s.GetOneLineWidth(hint, 900) - 28, 664, f.s.GetOneLineWidth(hint, 900) + 28, 36, h.panelDark)
        sc.DrawText(hint, 1232 - f.s.GetOneLineWidth(hint, 900) - 14, 669, &hFFFFFFE0, f.s)
    end if
    if ui.showFps then sc.DrawText("FPS " + Int(ui.fps + 0.5).ToStr(), 600, 34, &hFFFFFFFF, f.mb)
end sub

sub DrawNeighborCard(r as Object, w as Object, ui as Object)
    cfg = w.cfg
    h = cfg.hud
    sc = r.screen
    f = r.fonts
    n = w.neighbors[w.sel]
    x0 = 48
    y0 = 478
    DrawPanel(r, x0, y0, 452, 218, h.panel)
    sc.DrawText(n.first, x0 + 18, y0 + 10, h.ink, f.l)
    ml = MoodLabel(w, n.mood)
    nw = f.l.GetOneLineWidth(n.first, 300)
    sc.DrawRect(x0 + 30 + nw, y0 + 18, 14, 14, ml.color)
    sc.DrawText(ml.text, x0 + 52 + nw, y0 + 14, h.inkSoft, f.m)
    ' mood bar centred on zero
    bx = x0 + 284
    sc.DrawRect(bx, y0 + 22, 150, 8, h.barBg)
    mw = Int(Abs(n.mood) / 100 * 75)
    if n.mood >= 0 then
        sc.DrawRect(bx + 75, y0 + 22, mw, 8, ml.color)
    else
        sc.DrawRect(bx + 75 - mw, y0 + 22, mw, 8, ml.color)
    end if
    sc.DrawRect(bx + 74, y0 + 18, 2, 16, h.ink)
    ' status line
    st = "Free time"
    if n.job <> invalid then st = JobLevel(w, n).title + " (" + cfg.job.careers[n.job.career].name + ")"
    if n.away <> invalid then st = "At work until " + MinuteText(n.away.until)
    sc.DrawText(st, x0 + 18, y0 + 48, h.inkSoft, f.s)
    ' needs: two columns of four
    ids = cfg.needs.ids
    for i = 0 to ids.Count() - 1
        k = ids[i]
        col = i \ 4
        row = i mod 4
        x = x0 + 18 + col * 216
        y = y0 + 80 + row * 33
        sc.DrawText(cfg.needs.labels[k], x, y, h.ink, f.s)
        v = n.needs[k]
        bc = h.barHigh
        if v < 55 then bc = h.barMid
        if v < 25 then bc = h.barLow
        sc.DrawRect(x + 90, y + 8, 104, 14, h.barBg)
        sc.DrawRect(x + 90, y + 8, Int(104 * v / 100), 14, bc)
    end for
    ' action queue chips above the card
    chips = []
    if n.action <> invalid then chips.Push(ActionLabel(w, n.action))
    for each a in n.queue
        chips.Push(ActionLabel(w, a))
    end for
    x = x0
    for i = 0 to chips.Count() - 1
        if i < 4 then
            tw = f.s.GetOneLineWidth(chips[i], 260)
            col = h.panel
            tc = h.ink
            if i = 0 then
                col = h.accent
                tc = &hFFFFFFFF
            end if
            DrawPanel(r, x, y0 - 46, tw + 28, 36, col)
            sc.DrawText(chips[i], x + 14, y0 - 41, tc, f.s)
            x = x + tw + 36
        end if
    end for
end sub

function MinuteText(t as Float) as String
    m = Int(t - Int(t / 1440) * 1440)
    hh = m \ 60
    mm = m mod 60
    ap = "am"
    if hh >= 12 then ap = "pm"
    h12 = hh mod 12
    if h12 = 0 then h12 = 12
    s = mm.ToStr()
    if mm < 10 then s = "0" + s
    return h12.ToStr() + ":" + s + " " + ap
end function

' New sim events become toasts at the top centre; each stays cfg.hud.toastSeconds.
sub DrawToasts(r as Object, w as Object, ui as Object)
    h = w.cfg.hud
    f = r.fonts.m
    while ui.seen < w.events.Count()
        e = w.events[ui.seen]
        ui.toasts.Push({ text: e.text, kind: e.kind, left: h.toastSeconds })
        ui.seen = ui.seen + 1
    end while
    while ui.toasts.Count() > h.maxToasts
        ui.toasts.Shift()
    end while
    y = 118
    for each t in ui.toasts
        tw = f.GetOneLineWidth(t.text, 900)
        col = h.panelDark
        if t.kind = "fire" or t.kind = "warn" then col = &hB8433BEE
        if t.kind = "money" or t.kind = "job" then col = &h2A7F74EE
        DrawPanel(r, 640 - tw / 2 - 22, y, tw + 44, 42, col)
        r.screen.DrawText(t.text, 640 - tw / 2, y + 7, &hFFFFFFFF, f)
        y = y + 50
    end for
end sub

sub AgeToasts(ui as Object, dt as Float)
    i = 0
    while i < ui.toasts.Count()
        ui.toasts[i].left = ui.toasts[i].left - dt
        if ui.toasts[i].left <= 0 then
            ui.toasts.Delete(i)
        else
            i = i + 1
        end if
    end while
end sub

' ---------------------------------------------------------------- menus

' A card of choices: { title, items: [{ label, disabled, ... }], index, x, y }
function OpenMenu(ui as Object, title as String, items as Object, x as Float, y as Float, kind as String) as Object
    m = { title: title, items: items, index: 0, x: x, y: y, kind: kind }
    for i = 0 to items.Count() - 1
        if items[i].disabled = "" then
            m.index = i
            exit for
        end if
    end for
    ui.menu = m
    ui.prevMode = ui.mode
    ui.mode = "menu"
    return m
end function

sub DrawMenu(r as Object, w as Object, ui as Object)
    m = ui.menu
    if m = invalid then return
    h = w.cfg.hud
    f = r.fonts
    sc = r.screen
    wmax = f.mb.GetOneLineWidth(m.title, 600) + 40
    for each it in m.items
        tw = f.m.GetOneLineWidth(it.label, 600) + 48
        if it.disabled <> "" then tw = tw + f.s.GetOneLineWidth(it.disabled, 400) + 16
        if tw > wmax then wmax = tw
    end for
    if wmax < 260 then wmax = 260
    rowH = 44
    hgt = 58 + m.items.Count() * rowH + 12
    x = Int(m.x + 40)
    y = Int(m.y - hgt / 2)
    if x + wmax > 1240 then x = Int(m.x - 40 - wmax)
    if x < 40 then x = 40
    if y < 110 then y = 110
    if y + hgt > 700 then y = 700 - hgt
    DrawPanel(r, x + 4, y + 6, wmax, hgt, &h00000040)
    DrawPanel(r, x, y, wmax, hgt, h.panel)
    sc.DrawText(m.title, x + 20, y + 12, h.accent, f.mb)
    sc.DrawRect(x + 20, y + 48, wmax - 40, 2, h.barBg)
    for i = 0 to m.items.Count() - 1
        it = m.items[i]
        ry = y + 58 + i * rowH
        tc = h.ink
        if it.disabled <> "" then tc = &hA0A4ABFF
        if i = m.index then
            DrawPanel(r, x + 10, ry, wmax - 20, rowH - 4, h.accent)
            tc = &hFFFFFFFF
        end if
        sc.DrawText(it.label, x + 24, ry + 6, tc, f.m)
        if it.disabled <> "" then
            dc = &hB0B4BBFF
            if i = m.index then dc = &hFFFFFFB0
            sc.DrawText(it.disabled, x + wmax - 24 - f.s.GetOneLineWidth(it.disabled, 400), ry + 9, dc, f.s)
        end if
    end for
end sub

' ---------------------------------------------------------------- buy mode

sub DrawBuy(r as Object, w as Object, ui as Object)
    cfg = w.cfg
    h = cfg.hud
    f = r.fonts
    sc = r.screen
    list = BuyEntries(w)
    rows = cfg.buy.rows
    x = 48
    y = 120
    wd = 430
    DrawPanel(r, x, y, wd, 74 + rows * 50, h.panel)
    title = "Buy Furniture"
    if ui.mode = "pick" then title = "Pick an object to move or sell"
    sc.DrawText(title, x + 20, y + 14, h.accent, f.mb)
    sc.DrawRect(x + 20, y + 52, wd - 40, 2, h.barBg)
    if ui.buyIndex < ui.buyTop then ui.buyTop = ui.buyIndex
    if ui.buyIndex >= ui.buyTop + rows then ui.buyTop = ui.buyIndex - rows + 1
    for i = 0 to rows - 1
        k = ui.buyTop + i
        if k < list.Count() then
            e = list[k]
            ry = y + 62 + i * 50
            tc = h.ink
            pc = h.inkSoft
            if k = ui.buyIndex and ui.mode = "buy" then
                DrawPanel(r, x + 10, ry, wd - 20, 46, h.accent)
                tc = &hFFFFFFFF
                pc = &hFFFFFFD0
            end if
            sc.DrawText(e.label, x + 24, ry + 9, tc, f.m)
            if e.price > 0 then
                ps = Money(e.price)
                if w.household.funds < e.price then pc = h.barLow
                sc.DrawText(ps, x + wd - 24 - f.m.GetOneLineWidth(ps, 200), ry + 9, pc, f.m)
            end if
        end if
    end for
    if ui.buyTop > 0 then sc.DrawText("more above", x + wd - 130, y + 18, h.inkSoft, f.s)
    if ui.buyTop + rows < list.Count() then sc.DrawText("more below", x + wd - 130, y + 74 + rows * 50 - 30, h.inkSoft, f.s)
    hint = "OK choose    Back done    Rew/FF turn view"
    if ui.mode = "place" then hint = "OK place    Play rotate    Back cancel    Rew/FF turn view"
    if ui.mode = "pick" then hint = "OK pick an object    Back to the list"
    tw = f.s.GetOneLineWidth(hint, 900)
    DrawPanel(r, 1232 - tw - 28, 664, tw + 28, 36, h.panelDark)
    sc.DrawText(hint, 1232 - tw - 14, 669, &hFFFFFFE0, f.s)
    if ui.mode = "place" and ui.ghost <> invalid then
        it = w.cat[ui.ghost.item]
        msg = it.name
        if ui.moving = invalid then msg = msg + "  " + Money(it.price)
        if not ui.ghost.ok then msg = ui.ghost.reason
        tw = f.m.GetOneLineWidth(msg, 900)
        col = h.panelDark
        if not ui.ghost.ok then col = &hB8433BEE
        DrawPanel(r, 640 - tw / 2 - 20, 600, tw + 40, 44, col)
        sc.DrawText(msg, 640 - tw / 2, 607, &hFFFFFFFF, f.m)
    end if
end sub

function BuyEntries(w as Object) as Object
    out = [{ label: "Move or sell...", id: "", price: 0 }]
    for each id in w.cfg.buy.list
        out.Push({ label: w.cat[id].name, id: id, price: w.cat[id].price })
    end for
    return out
end function

sub UpdateGhost(r as Object, w as Object, ui as Object)
    g = ui.ghost
    if g = invalid then return
    ct = CursorTile(r, ui, w.lot)
    fp = Footprint(w.cat, g)
    g.x = ct[0] - Int((fp.w - 1) / 2)
    g.z = ct[1] - Int((fp.d - 1) / 2)
    ign = ""
    if ui.moving <> invalid then ign = ui.moving
    res = CanPlace(w.lot, w.cat, g.item, g.x, g.z, g.rot, ign)
    g.ok = res.ok
    g.reason = res.reason
    if g.ok and ui.moving = invalid and w.household.funds < w.cat[g.item].price then
        g.ok = false
        g.reason = "Not enough money"
    end if
end sub

' Buy, move or sell; returns a short message for the toast list.
function PlaceGhost(r as Object, w as Object, ui as Object) as Boolean
    g = ui.ghost
    UpdateGhost(r, w, ui)
    if not g.ok then return false
    if ui.moving <> invalid then
        o = ObjectById(w.lot, ui.moving)
        o.x = g.x
        o.z = g.z
        o.rot = g.rot
        Notify(w, "Moved the " + w.cat[o.item].name + ".", "info")
    else
        AddObject(w.lot, g.item, g.x, g.z, g.rot)
        w.household.funds = w.household.funds - w.cat[g.item].price
        Notify(w, "Bought: " + w.cat[g.item].name + " (" + Money(w.cat[g.item].price) + ")", "money")
    end if
    LotChanged(r, w)
    return true
end function

sub SellObject(r as Object, w as Object, o as Object)
    for each n in w.neighbors
        if n.action <> invalid then
            if n.action.obj = o.id or n.attach = o.id then StopAction(w, n)
        end if
    end for
    for i = 0 to w.lot.objects.Count() - 1
        if w.lot.objects[i].id = o.id then
            w.lot.objects.Delete(i)
            exit for
        end if
    end for
    v = Int(w.cat[o.item].price * w.cfg.buy.sellBack)
    w.household.funds = w.household.funds + v
    Notify(w, "Sold the " + w.cat[o.item].name + " for " + Money(v) + ".", "money")
    LotChanged(r, w)
end sub

sub LotChanged(r as Object, w as Object)
    RebuildLot(w.lot, w.cat, w.cfg)
    r.dirty = true
    r.floorDirty = true
end sub

' ---------------------------------------------------------------- input

' A key press or release. Returns "exit" to leave the app.
function HandleKey(r as Object, w as Object, ui as Object, code as Integer) as String
    k = Keys()
    if code >= 100 then
        if ui.held = code - 100 then ui.held = invalid
        return ""
    end if
    dirs = [k.up, k.down, k.left, k.right]
    isDir = code = k.up or code = k.down or code = k.left or code = k.right
    if ui.mode = "menu" then return MenuKey(r, w, ui, code)
    if ui.mode = "buy" then
        list = BuyEntries(w)
        if code = k.up then ui.buyIndex = (ui.buyIndex - 1 + list.Count()) mod list.Count()
        if code = k.down then ui.buyIndex = (ui.buyIndex + 1) mod list.Count()
        if code = k.back then
            ui.mode = "live"
            w.speed = ui.lastSpeed
        end if
        if code = k.rew then RotateView(r, ui, w.lot, -1)
        if code = k.fwd then RotateView(r, ui, w.lot, 1)
        if code = k.ok then
            e = list[ui.buyIndex]
            if e.id = "" then
                ui.mode = "pick"
            else
                ui.mode = "place"
                ui.moving = invalid
                ui.ghost = { item: e.id, x: 0, z: 0, rot: 0, ok: false, reason: "" }
                UpdateGhost(r, w, ui)
            end if
        end if
        return ""
    end if
    if isDir then
        MoveCursor(r, ui, w.lot, code, r.cfg.cursor.tapPx)
        ui.held = code
        ui.heldT = 0
        if ui.mode = "place" then UpdateGhost(r, w, ui)
        return ""
    end if
    if code = k.rew or code = k.fwd then
        d = 1
        if code = k.rew then d = -1
        RotateView(r, ui, w.lot, d)
        if ui.mode = "place" then UpdateGhost(r, w, ui)
        return ""
    end if
    if ui.mode = "place" then
        if code = k.play or code = k.replay then
            ui.ghost.rot = (ui.ghost.rot + 1) mod 4
            UpdateGhost(r, w, ui)
        else if code = k.ok then
            if PlaceGhost(r, w, ui) then
                ui.mode = "buy"
                ui.ghost = invalid
                ui.moving = invalid
            end if
        else if code = k.back then
            ui.mode = "buy"
            ui.ghost = invalid
            ui.moving = invalid
        end if
        return ""
    end if
    if ui.mode = "pick" then
        if code = k.back then ui.mode = "buy"
        if code = k.ok then
            ct = CursorTile(r, ui, w.lot)
            o = ObjectAt(w.lot, w.cat, ct[0], ct[1])
            if o <> invalid then
                it = w.cat[o.item]
                items = [{ label: "Move", disabled: "", cmd: "move" }, { label: "Sell for " + Money(Int(it.price * w.cfg.buy.sellBack)), disabled: "", cmd: "sell" }, { label: "Never mind", disabled: "", cmd: "close" }]
                p = ScreenOf(r, w.lot, ct[0] + 0.5, ct[1] + 0.5)
                m = OpenMenu(ui, it.name, items, p[0], p[1], "pick")
                m.obj = o.id
            end if
        end if
        return ""
    end if
    ' live mode
    if code = k.play then
        w.speed = (w.speed + 1) mod 4
        if w.speed > 0 then ui.lastSpeed = w.speed
    else if code = k.replay then
        SwitchNeighbor(r, w, ui)
    else if code = k.info then
        OpenOptions(r, w, ui)
    else if code = k.back then
        OpenMenu(ui, "Leave " + w.cfg.title + "?", [{ label: "Keep playing", disabled: "", cmd: "close" }, { label: "Quit", disabled: "", cmd: "quit" }], 440, 360, "quit")
    else if code = k.ok then
        OpenActionMenu(r, w, ui)
    end if
    if ui.quit then return "exit"
    return ""
end function

sub MoveCursor(r as Object, ui as Object, lot as Object, code as Integer, px as Float)
    k = Keys()
    if code = k.up then ui.curY = ui.curY - px / 2
    if code = k.down then ui.curY = ui.curY + px / 2
    if code = k.left then ui.curX = ui.curX - px
    if code = k.right then ui.curX = ui.curX + px
    ClampCursor(r, ui, lot)
end sub

' Held D-pad: glide.
sub UpdateHeld(r as Object, w as Object, ui as Object, dt as Float)
    if ui.held = invalid then return
    if ui.mode <> "live" and ui.mode <> "place" and ui.mode <> "pick" then return
    ui.heldT = ui.heldT + dt
    if ui.heldT > r.cfg.cursor.repeatDelay then
        MoveCursor(r, ui, w.lot, ui.held, r.cfg.cursor.speed * dt)
        if ui.mode = "place" then UpdateGhost(r, w, ui)
    end if
end sub

sub SwitchNeighbor(r as Object, w as Object, ui as Object)
    for i = 1 to w.neighbors.Count()
        k = (w.sel + i) mod w.neighbors.Count()
        if w.neighbors[k].visible then
            w.sel = k
            exit for
        end if
    end for
    n = w.neighbors[w.sel]
    CursorTo(r, ui, w.lot, n.x, n.z)
end sub

' The neighbor whose sprite is under the cursor (screen distance), or invalid.
function NeighborUnderCursor(r as Object, w as Object, ui as Object) as Dynamic
    best = invalid
    bd = r.cfg.cursor.pickRadius
    for each n in w.neighbors
        if n.visible then
            v = ToView(w.lot, r.view, n.x, n.z)
            dx = IsoX(r, v[0], v[1]) - ui.curX
            dy = IsoY(r, v[0], v[1]) - 40 - ui.curY
            if Abs(dy) < 60 then dy = 0
            d = Sqr(dx * dx + dy * dy)
            if d < bd then
                bd = d
                best = n
            end if
        end if
    end for
    return best
end function

sub OpenActionMenu(r as Object, w as Object, ui as Object)
    n = w.neighbors[w.sel]
    sp = [640, 360]
    v = ToView(w.lot, r.view, CursorLot(r, ui, w.lot)[0], CursorLot(r, ui, w.lot)[1])
    sx = IsoX(r, v[0], v[1]) - r.camX + 640
    sy = IsoY(r, v[0], v[1]) - r.camY + 360
    m = NeighborUnderCursor(r, w, ui)
    if m <> invalid then
        if m.id = n.id then
            items = []
            if n.action <> invalid then items.Push({ label: "Stop: " + ActionLabel(w, n.action), disabled: "", cmd: "cancel", index: 0 })
            for i = 0 to n.queue.Count() - 1
                items.Push({ label: "Stop: " + ActionLabel(w, n.queue[i]), disabled: "", cmd: "cancel", index: i + 1 })
            end for
            items.Push({ label: "Close", disabled: "", cmd: "close" })
            OpenMenu(ui, n.first, items, sx, sy, "self")
            return
        end if
        items = []
        for each e in MenuFor(w, n, { kind: "neighbor", id: m.id })
            e.cmd = "order"
            items.Push(e)
        end for
        items.Push({ label: "Switch to " + m.first, disabled: "", cmd: "select" })
        mm = OpenMenu(ui, m.first + "  (" + RelText(w, n, m) + ")", items, sx, sy, "neighbor")
        mm.target = { kind: "neighbor", id: m.id }
        return
    end if
    if n.away <> invalid then
        Notify(w, n.first + " is at work.", "info")
        return
    end if
    ct = CursorTile(r, ui, w.lot)
    o = ObjectAt(w.lot, w.cat, ct[0], ct[1])
    if o <> invalid then
        items = []
        for each e in MenuFor(w, n, { kind: "object", id: o.id })
            e.cmd = "order"
            items.Push(e)
        end for
        if items.Count() = 0 then items.Push({ label: "Nothing to do here", disabled: "", cmd: "close" })
        mm = OpenMenu(ui, w.cat[o.item].name, items, sx, sy, "object")
        mm.target = { kind: "object", id: o.id }
        return
    end if
    if Walkable(w.lot, ct[0], ct[1]) then
        mm = OpenMenu(ui, "Here", [{ label: "Walk Here", disabled: "", cmd: "order", act: "walk_here" }], sx, sy, "ground")
        mm.target = { kind: "ground", x: ct[0], z: ct[1] }
    end if
end sub

function RelText(w as Object, n as Object, m as Object) as String
    rl = Rel(w, n.id, m.id)
    for each l in w.cfg.social.labels
        if rl.friend >= l.min then
            t = l.text
            if rl.romance >= w.cfg.socials.kiss.needRomance then t = t + ", in love"
            return t
        end if
    end for
    return ""
end function

sub OpenOptions(r as Object, w as Object, ui as Object)
    au = "Off"
    if w.autonomy then au = "On"
    fp = "Off"
    if ui.showFps then fp = "On"
    wm = r.cfg.walls.mode
    names = { cutaway: "Cutaway", up: "Up", down: "Down" }
    other = w.neighbors[(w.sel + 1) mod w.neighbors.Count()]
    items = [{ label: "Buy Furniture", disabled: "", cmd: "buy" }, { label: "Free Will: " + au, disabled: "", cmd: "autonomy" }, { label: "Walls: " + names[wm], disabled: "", cmd: "walls" }, { label: "Show FPS: " + fp, disabled: "", cmd: "fps" }, { label: "Switch to " + other.first, disabled: "", cmd: "switch" }, { label: "Resume", disabled: "", cmd: "close" }]
    OpenMenu(ui, "Options", items, 440, 360, "options")
end sub

function MenuKey(r as Object, w as Object, ui as Object, code as Integer) as String
    k = Keys()
    m = ui.menu
    n = m.items.Count()
    if code = k.up then m.index = (m.index - 1 + n) mod n
    if code = k.down then m.index = (m.index + 1) mod n
    if code = k.back or code = k.left then
        CloseMenu(ui)
        return ""
    end if
    if code <> k.ok then return ""
    it = m.items[m.index]
    if it.disabled <> "" then return ""
    cmd = it.cmd
    nb = w.neighbors[w.sel]
    CloseMenu(ui)
    if cmd = "order" then OrderFromMenu(w, nb, it, m.target)
    if cmd = "cancel" then CancelAction(w, nb, it.index)
    if cmd = "select" then
        for i = 0 to w.neighbors.Count() - 1
            if w.neighbors[i].id = m.target.id then w.sel = i
        end for
    end if
    if cmd = "switch" then SwitchNeighbor(r, w, ui)
    if cmd = "autonomy" then
        w.autonomy = not w.autonomy
        OpenOptions(r, w, ui)
        ui.menu.index = 1
    end if
    if cmd = "fps" then
        ui.showFps = not ui.showFps
        OpenOptions(r, w, ui)
        ui.menu.index = 3
    end if
    if cmd = "walls" then
        nxt = { cutaway: "up", up: "down", down: "cutaway" }
        r.cfg.walls.mode = nxt[r.cfg.walls.mode]
        OpenOptions(r, w, ui)
        ui.menu.index = 2
    end if
    if cmd = "buy" then
        ui.lastSpeed = w.speed
        if ui.lastSpeed = 0 then ui.lastSpeed = 1
        w.speed = 0
        ui.mode = "buy"
    end if
    if cmd = "quit" then
        ui.quit = true
        return "exit"
    end if
    if cmd = "move" then
        o = ObjectById(w.lot, m.obj)
        ui.mode = "place"
        ui.moving = o.id
        ui.ghost = { item: o.item, x: o.x, z: o.z, rot: o.rot, ok: true, reason: "" }
        UpdateGhost(r, w, ui)
    end if
    if cmd = "sell" then
        SellObject(r, w, ObjectById(w.lot, m.obj))
        ui.mode = "pick"
    end if
    return ""
end function

sub CloseMenu(ui as Object)
    prev = ui.prevMode
    ui.menu = invalid
    if prev = "pick" then
        ui.mode = "pick"
    else
        ui.mode = "live"
    end if
end sub
