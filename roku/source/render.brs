' The isometric dollhouse renderer: roScreen + Draw2D at 1280x720, double buffered. Every sprite was pre-rendered at
' the exact on-screen scale (scripts/render_sprites.mjs), so a frame only copies bitmap regions; nothing is scaled.
' Four view rotations: the lot is turned under a fixed camera, and each object, wall and neighbor picks the sprite
' drawn at its turned orientation. Depth: the painter's algorithm over view tiles (furniture is cut into one sprite
' per tile, walls sit on tile edges), with neighbors merged in by tile.

function NewRenderer(cfg as Object, screen as Object) as Object
    r = { cfg: cfg, screen: screen, view: 0, camX: 0.0, camY: 0.0, statics: invalid, floor: invalid, floorView: -1, floorGrid: false, dirty: true, frame: 0, clock: 0.0 }
    r.tw = cfg.iso.tileW
    r.th = cfg.iso.tileH
    r.hw = cfg.iso.tileW / 2
    r.hh = cfg.iso.tileH / 2
    r.pages = []
    for each p in SpritePages()
        bmp = CreateObject("roBitmap", p)
        if bmp = invalid then print "missing art: " + p
        r.pages.Push(bmp)
    end for
    r.table = SpriteTable()
    r.reg = {}
    fr = CreateObject("roFontRegistry")
    r.fonts = { s: fr.GetDefaultFont(20, false, false), m: fr.GetDefaultFont(24, false, false), mb: fr.GetDefaultFont(24, true, false), l: fr.GetDefaultFont(30, true, false), xl: fr.GetDefaultFont(44, true, false) }
    return r
end function

' The roRegion for a sprite name (made on first use), with its anchor: { reg, ax, ay, w, h } or invalid.
function Spr(r as Object, name as String) as Dynamic
    s = r.reg[name]
    if s <> invalid then return s
    t = r.table[name]
    if t = invalid then return invalid
    bmp = r.pages[t[0]]
    if bmp = invalid then return invalid
    s = { reg: CreateObject("roRegion", bmp, t[1], t[2], t[3], t[4]), ax: t[5], ay: t[6], w: t[3], h: t[4] }
    r.reg[name] = s
    return s
end function

' Draw a sprite with its anchor at screen (x, y); skipped when off screen.
sub DrawSpr(r as Object, name as String, x as Float, y as Float)
    s = Spr(r, name)
    if s = invalid then return
    px = Int(x - s.ax)
    py = Int(y - s.ay)
    if px > 1280 or py > 720 or px + s.w < 0 or py + s.h < 0 then return
    r.screen.DrawObject(px, py, s.reg)
end sub

sub DrawSprTint(r as Object, name as String, x as Float, y as Float, rgba as Integer)
    s = Spr(r, name)
    if s = invalid then return
    r.screen.DrawObject(Int(x - s.ax), Int(y - s.ay), s.reg, rgba)
end sub

' ---------------------------------------------------------------- view geometry

' Lot point (x, z) -> view point for view rotation v.
function ToView(lot as Object, v as Integer, x as Float, z as Float) as Object
    if v = 0 then return [x, z]
    if v = 1 then return [lot.d - z, x]
    if v = 2 then return [lot.w - x, lot.d - z]
    return [z, lot.w - x]
end function

function FromView(lot as Object, v as Integer, vx as Float, vz as Float) as Object
    if v = 0 then return [vx, vz]
    if v = 1 then return [vz, lot.d - vx]
    if v = 2 then return [lot.w - vx, lot.d - vz]
    return [lot.w - vz, vx]
end function

function Rot4(a as Integer) as Integer
    return ((a mod 4) + 4) mod 4
end function

' View point -> "iso pixels" (before the camera offset).
function IsoX(r as Object, vx as Float, vz as Float) as Float
    return (vx - vz) * r.hw
end function

function IsoY(r as Object, vx as Float, vz as Float) as Float
    return (vx + vz) * r.hh
end function

function ScreenOf(r as Object, lot as Object, x as Float, z as Float) as Object
    p = ToView(lot, r.view, x, z)
    return [IsoX(r, p[0], p[1]) - r.camX + 640, IsoY(r, p[0], p[1]) - r.camY + 360]
end function

' The view-space rectangle an object covers: { vx, vz, w, d, sr }.
function ViewRect(r as Object, lot as Object, cat as Object, o as Object) as Object
    fp = Footprint(cat, o)
    a = ToView(lot, r.view, fp.x, fp.z)
    b = ToView(lot, r.view, fp.x + fp.w, fp.z + fp.d)
    vx = a[0]
    if b[0] < vx then vx = b[0]
    vz = a[1]
    if b[1] < vz then vz = b[1]
    w = Abs(b[0] - a[0])
    d = Abs(b[1] - a[1])
    return { vx: Int(vx + 0.01), vz: Int(vz + 0.01), w: Int(w + 0.01), d: Int(d + 0.01), sr: Rot4(o.rot - r.view) }
end function

' Turn the view by one quarter (dir = 1 or -1), keeping the cursor's lot point under the cursor.
sub RotateView(r as Object, ui as Object, lot as Object, dir as Integer)
    p = CursorLot(r, ui, lot)
    r.view = Rot4(r.view + dir)
    v = ToView(lot, r.view, p[0], p[1])
    ui.curX = IsoX(r, v[0], v[1])
    ui.curY = IsoY(r, v[0], v[1])
    r.camX = ui.curX
    r.camY = ui.curY
    r.dirty = true
end sub

' The lot point under the cursor (continuous).
function CursorLot(r as Object, ui as Object, lot as Object) as Object
    a = ui.curX / r.hw
    b = ui.curY / r.hh
    vx = (a + b) / 2
    vz = (b - a) / 2
    return FromView(lot, r.view, vx, vz)
end function

function CursorTile(r as Object, ui as Object, lot as Object) as Object
    p = CursorLot(r, ui, lot)
    return [Int(p[0]), Int(p[1])]
end function

' ---------------------------------------------------------------- floor layer

' The floor, rugs and (in buy mode) a grid, drawn once per view into one bitmap.
sub BuildFloor(r as Object, w as Object, grid as Boolean)
    lot = w.lot
    vw = lot.w
    vd = lot.d
    if r.view mod 2 = 1 then
        vw = lot.d
        vd = lot.w
    end if
    pad = 40
    bw = (vw + vd) * r.hw + pad * 2
    bh = (vw + vd) * r.hh + pad * 2
    if r.floor = invalid or r.floor.GetWidth() <> bw or r.floor.GetHeight() <> bh then
        r.floor = invalid
        r.floor = CreateObject("roBitmap", { width: bw, height: bh, AlphaEnable: true })
    end if
    bmp = r.floor
    bmp.Clear(r.cfg.background)
    r.floorOX = vd * r.hw + pad
    r.floorOY = pad
    sr = Rot4(-r.view)
    for s = 0 to vw + vd - 2
        for vx = 0 to vw - 1
            vz = s - vx
            if vz >= 0 and vz < vd then
                p = FromView(lot, r.view, vx + 0.5, vz + 0.5)
                kind = lot.floor[Int(p[1]) * lot.w + Int(p[0])]
                sp = Spr(r, "floor_" + kind + "_r" + sr.ToStr())
                if sp <> invalid then bmp.DrawObject(Int(r.floorOX + IsoX(r, vx + 0.5, vz + 0.5) - sp.ax), Int(r.floorOY + IsoY(r, vx + 0.5, vz + 0.5) - sp.ay), sp.reg)
            end if
        end for
    end for
    for each rug in lot.rugs
        vr = ViewRect(r, lot, w.cat, rug)
        for i = 0 to vr.w - 1
            for j = 0 to vr.d - 1
                sp = Spr(r, rug.item + "_r" + vr.sr.ToStr() + "_" + i.ToStr() + j.ToStr())
                if sp <> invalid then bmp.DrawObject(Int(r.floorOX + IsoX(r, vr.vx + i + 0.5, vr.vz + j + 0.5) - sp.ax), Int(r.floorOY + IsoY(r, vr.vx + i + 0.5, vr.vz + j + 0.5) - sp.ay), sp.reg)
            end for
        end for
    end for
    if grid then
        g = Spr(r, "ui_cursor_grid")
        for vx = 0 to vw - 1
            for vz = 0 to vd - 1
                p = FromView(lot, r.view, vx + 0.5, vz + 0.5)
                if lot.floor[Int(p[1]) * lot.w + Int(p[0])] <> "road" then bmp.DrawObject(Int(r.floorOX + IsoX(r, vx + 0.5, vz + 0.5) - g.ax), Int(r.floorOY + IsoY(r, vx + 0.5, vz + 0.5) - g.ay), g.reg)
            end for
        end for
    end if
    bmp.Finish()
    r.floorView = r.view
    r.floorGrid = grid
end sub

' ---------------------------------------------------------------- static drawables

' Furniture chunks, yard props and wall pieces for the current view, sorted back to front.
sub BuildStatics(r as Object, w as Object)
    lot = w.lot
    cat = w.cat
    list = []
    for each o in lot.objects
        vr = ViewRect(r, lot, cat, o)
        for i = 0 to vr.w - 1
            for j = 0 to vr.d - 1
                vx = vr.vx + i + 0.5
                vz = vr.vz + j + 0.5
                list.Push({ k: "obj", o: o, suffix: "_r" + vr.sr.ToStr() + "_" + i.ToStr() + j.ToStr(), d: vx + vz, ix: IsoX(r, vx, vz), iy: IsoY(r, vx, vz) })
            end for
        end for
    end for
    for each p in lot.props
        c = ToView(lot, r.view, p.x + 0.5, p.z + 0.5)
        name = "prop_" + p.kind + "_r0"
        if p.kind = "mailbox" then name = "prop_mailbox_r" + Rot4(-r.view).ToStr()
        list.Push({ k: "spr", name: name, d: c[0] + c[1], ix: IsoX(r, c[0], c[1]), iy: IsoY(r, c[0], c[1]) })
    end for
    for each key in lot.walls
        kind = lot.walls[key]
        horiz = Left(key, 1) = "h"
        parts = Mid(key, 2).Split(",")
        x = parts[0].ToInt()
        z = parts[1].ToInt()
        if horiz then
            a = ToView(lot, r.view, x, z)
            b = ToView(lot, r.view, x + 1, z)
        else
            a = ToView(lot, r.view, x, z)
            b = ToView(lot, r.view, x, z + 1)
        end if
        if Abs(a[1] - b[1]) < 0.01 then
            axis = "a"
            k = a[1]
            i = a[0]
            if b[0] < i then i = b[0]
            mx = i + 0.5
            mz = k
            nearT = FromView(lot, r.view, i + 0.5, k + 0.5)
            farT = FromView(lot, r.view, i + 0.5, k - 0.5)
        else
            axis = "b"
            k = a[0]
            j = a[1]
            if b[1] < j then j = b[1]
            mx = k
            mz = j + 0.5
            nearT = FromView(lot, r.view, k + 0.5, j + 0.5)
            farT = FromView(lot, r.view, k - 0.5, j + 0.5)
        end if
        nearIn = TileInHouse(lot, nearT)
        farIn = TileInHouse(lot, farT)
        face = "out"
        if nearIn then
            face = "in"
            if lot.floor[Int(nearT[1]) * lot.w + Int(nearT[0])] = "bath" then face = "bath"
        end if
        list.Push({ k: "wall", kind: kind, axis: axis, face: face, nearIn: nearIn, farIn: farIn, mx: mx, mz: mz, d: mx + mz, ix: IsoX(r, mx, mz), iy: IsoY(r, mx, mz) })
    end for
    SortByDepth(list)
    r.statics = list
    r.dirty = false
end sub

function TileInHouse(lot as Object, p as Object) as Boolean
    x = Int(p[0])
    z = Int(p[1])
    if not InLot(lot, x, z) then return false
    return lot.house[z * lot.w + x]
end function

' Back to front (insertion sort; stable, and lists arrive nearly sorted).
sub SortByDepth(a as Object)
    for i = 1 to a.Count() - 1
        v = a[i]
        j = i - 1
        while j >= 0
            if a[j].d <= v.d then exit while
            a[j + 1] = a[j]
            j = j - 1
        end while
        a[j + 1] = v
    end for
end sub

' Is a wall piece drawn full height this frame?
function WallFull(r as Object, it as Object, focus as Dynamic) as Boolean
    mode = r.cfg.walls.mode
    if mode = "up" then return true
    if mode = "down" then return false
    if not it.nearIn then return false        ' a front wall of the house: always a stub in cutaway
    if not it.farIn then return true          ' a back wall: always up
    ' an inner wall drops when the focus point is just behind it
    if focus = invalid then return true
    rad = r.cfg.walls.nearRadius
    if it.axis = "a" then
        if focus[1] < it.mz and focus[1] > it.mz - rad and Abs(focus[0] - it.mx) < rad + 0.5 then return false
    else
        if focus[0] < it.mx and focus[0] > it.mx - rad and Abs(focus[1] - it.mz) < rad + 0.5 then return false
    end if
    return true
end function

' ---------------------------------------------------------------- neighbors and the carpool

' Pose sprite name for a neighbor's current animation.
function PoseName(r as Object, w as Object, n as Object) as String
    a = n.anim
    t = r.clock
    if a = "walk" then
        k = Int(t * 8 * (1 + (w.speed - 1) * 0.5)) mod 4
        if w.speed = 0 then k = 0
        return "walk" + k.ToStr()
    end if
    two = { eat: 0.9, talk: 1.6, cook: 1.4, dance: 2.6 }
    if two.DoesExist(a) then
        f = Int(t * two[a]) mod 2
        if w.speed = 0 then f = 0
        return a + f.ToStr()
    end if
    if a = "sit" or a = "sleep" or a = "floor" or a = "hug" or a = "wave" or a = "type" or a = "read" or a = "idle" then return a
    return "idle"
end function

' People (and the carpool car) as drawables: { k, n, d, ix, iy }.
function DynamicDrawables(r as Object, w as Object) as Object
    lot = w.lot
    out = []
    for each n in w.neighbors
        if n.visible then
            c = ToView(lot, r.view, n.x, n.z)
            d = Int(c[0]) + Int(c[1]) + 1.5
            if n.attach <> "" then
                o = ObjectById(lot, n.attach)
                if o <> invalid then
                    vr = ViewRect(r, lot, w.cat, o)
                    sr = Rot4(n.facing - r.view)
                    lying = n.anim = "sleep"
                    if lying or n.privacy or sr = 0 or sr = 1 then
                        d = vr.vx + vr.vz + vr.w + vr.d - 1 + 0.3
                    else
                        d = vr.vx + vr.vz + 1 - 0.3
                    end if
                end if
            end if
            out.Push({ k: "nb", n: n, d: d, ix: IsoX(r, c[0], c[1]), iy: IsoY(r, c[0], c[1]) })
        end if
    end for
    car = CarPos(w)
    if car <> invalid then
        c = ToView(lot, r.view, car.x, car.z)
        out.Push({ k: "spr", name: "prop_car_r" + Rot4(car.rot - r.view).ToStr(), d: c[0] + c[1] + 1, ix: IsoX(r, c[0], c[1]), iy: IsoY(r, c[0], c[1]) })
    end if
    SortByDepth(out)
    return out
end function

' ---------------------------------------------------------------- the frame

' Draw the lot. ui: cursor, mode and the buy ghost. Returns nothing; the HUD draws on top.
sub DrawWorld(r as Object, w as Object, ui as Object)
    lot = w.lot
    sc = r.screen
    grid = ui.mode = "buy" or ui.mode = "place"
    if r.dirty or r.statics = invalid then BuildStatics(r, w)
    if r.floorView <> r.view or r.floorGrid <> grid or r.floorDirty = true then
        BuildFloor(r, w, grid)
        r.floorDirty = false
    end if
    sc.Clear(r.cfg.background)
    ox = 640 - r.camX
    oy = 360 - r.camY
    sc.DrawObject(Int(ox - r.floorOX), Int(oy - r.floorOY), r.floor)
    focus = invalid
    cp = CursorLot(r, ui, lot)
    focus = ToView(lot, r.view, cp[0], cp[1])
    ' floor overlays: shadows, the selection ring, the cursor
    sel = w.neighbors[w.sel]
    for each n in w.neighbors
        if n.visible and n.anim <> "sleep" and n.anim <> "floor" then
            p = ScreenOf(r, lot, n.x, n.z)
            DrawSpr(r, "ui_blob", p[0], p[1])
        end if
    end for
    if sel.visible then
        p = ScreenOf(r, lot, sel.x, sel.z)
        DrawSpr(r, "ui_ring", p[0], p[1])
    end if
    if ui.mode = "live" or ui.mode = "buy" then
        ct = CursorTile(r, ui, lot)
        if InLot(lot, ct[0], ct[1]) then
            p = ScreenOf(r, lot, ct[0] + 0.5, ct[1] + 0.5)
            DrawSpr(r, "ui_cursor", p[0], p[1])
        end if
    end if
    if ui.mode = "place" and ui.ghost <> invalid then
        g = ui.ghost
        fp = Footprint(w.cat, g)
        tint = "ui_cursor_ok"
        if not g.ok then tint = "ui_cursor_bad"
        for z = fp.z to fp.z + fp.d - 1
            for x = fp.x to fp.x + fp.w - 1
                p = ScreenOf(r, lot, x + 0.5, z + 0.5)
                DrawSpr(r, tint, p[0], p[1])
            end for
        end for
    end if
    ' back to front: statics merged with people
    dyn = DynamicDrawables(r, w)
    st = r.statics
    i = 0
    j = 0
    hidden = ""
    if ui.mode = "place" and ui.moving <> invalid then hidden = ui.moving
    while i < st.Count() or j < dyn.Count()
        useDyn = false
        if j < dyn.Count() then
            if i >= st.Count() then
                useDyn = true
            else if dyn[j].d < st[i].d then
                useDyn = true
            end if
        end if
        if useDyn then
            it = dyn[j]
            j = j + 1
        else
            it = st[i]
            i = i + 1
        end if
        x = it.ix + ox
        y = it.iy + oy
        if it.k = "obj" then
            o = it.o
            if o.id <> hidden then
                name = o.item
                if o.fire and r.table.DoesExist(name + "~fire" + it.suffix) then
                    name = name + "~fire"
                else if o.on and r.table.DoesExist(name + "~on" + it.suffix) then
                    name = name + "~on"
                end if
                DrawSpr(r, name + it.suffix, x, y)
            end if
        else if it.k = "wall" then
            full = WallFull(r, it, focus)
            kind = it.kind
            if not full and kind = "window" then kind = "wall"
            fs = "stub"
            if full then fs = "full"
            DrawSpr(r, "wall_" + kind + "_" + fs + "_" + it.face + "_" + it.axis, x, y)
        else if it.k = "nb" then
            DrawNeighbor(r, w, it.n, x, y)
        else
            DrawSpr(r, it.name, x, y)
        end if
    end while
    ' placement ghost on top, see-through
    if ui.mode = "place" and ui.ghost <> invalid then
        g = ui.ghost
        vr = ViewRect(r, lot, w.cat, g)
        list = []
        for i = 0 to vr.w - 1
            for j = 0 to vr.d - 1
                list.Push({ d: i + j, i: i, j: j })
            end for
        end for
        SortByDepth(list)
        alpha = &hFFFFFFC8
        if not g.ok then alpha = &hFFB0B0A0
        for each c in list
            p = [IsoX(r, vr.vx + c.i + 0.5, vr.vz + c.j + 0.5) + ox, IsoY(r, vr.vx + c.i + 0.5, vr.vz + c.j + 0.5) + oy]
            DrawSprTint(r, g.item + "_r" + vr.sr.ToStr() + "_" + c.i.ToStr() + c.j.ToStr(), p[0], p[1], alpha)
        end for
    end if
    ' over everything in the world: effects and the selected neighbor's name
    for each f in w.fx
        n = NeighborById(w, f.who)
        if n <> invalid and n.visible then
            p = ScreenOf(r, lot, n.x, n.z)
            bob = Sin(r.clock * 4) * 3
            DrawSpr(r, "ui_" + f.kind, p[0] + 14, p[1] - 112 + bob)
        end if
    end for
    for each n in w.neighbors
        if n.visible and n.action <> invalid then
            if n.action.act = "social" or n.action.act = "social_recv" then
                if n.anim = "talk" and Int(r.clock * 1.5) mod 2 = 0 then
                    p = ScreenOf(r, lot, n.x, n.z)
                    DrawSpr(r, "ui_bubble", p[0] - 18, p[1] - 108)
                end if
            end if
        end if
    end for
    if sel.visible and ui.mode = "live" then
        p = ScreenOf(r, lot, sel.x, sel.z)
        f = r.fonts.s
        tw = f.GetOneLineWidth(sel.first, 300)
        top = p[1] - 132
        if sel.anim = "sleep" or sel.anim = "floor" then top = p[1] - 70
        sc.DrawRect(Int(p[0] - tw / 2 - 10), Int(top), tw + 20, 28, &h2D3440D0)
        sc.DrawText(sel.first, Int(p[0] - tw / 2), Int(top + 2), &hFFFFFFFF, f)
    end if
    if ui.mode = "live" or ui.mode = "buy" then
        DrawSpr(r, "ui_pointer", ui.curX + ox, ui.curY + oy)
    end if
end sub

sub DrawNeighbor(r as Object, w as Object, n as Object, x as Float, y as Float)
    sr = Rot4(n.facing - r.view)
    DrawSpr(r, "nb_" + n.sprite + "_" + PoseName(r, w, n) + "_r" + sr.ToStr(), x, y)
    if n.privacy then DrawSpr(r, "ui_privacy", x, y + 4)
end sub

' Glide the camera toward the cursor (it only moves once the cursor leaves the dead zone), clamped to the lot.
sub FollowCamera(r as Object, ui as Object, lot as Object, dt as Float)
    c = r.cfg.camera
    tx = r.camX
    ty = r.camY
    if ui.curX - tx > c.deadX then tx = ui.curX - c.deadX
    if tx - ui.curX > c.deadX then tx = ui.curX + c.deadX
    if ui.curY - ty > c.deadY then ty = ui.curY - c.deadY
    if ty - ui.curY > c.deadY then ty = ui.curY + c.deadY
    k = c.follow * dt
    if k > 1 then k = 1
    r.camX = r.camX + (tx - r.camX) * k
    r.camY = r.camY + (ty - r.camY) * k
end sub

' Keep the cursor on the lot (plus a margin), in view space.
sub ClampCursor(r as Object, ui as Object, lot as Object)
    vw = lot.w
    vd = lot.d
    if r.view mod 2 = 1 then
        vw = lot.d
        vd = lot.w
    end if
    a = ui.curX / r.hw
    b = ui.curY / r.hh
    vx = Clamp((a + b) / 2, 0.05, vw - 0.05)
    vz = Clamp((b - a) / 2, 0.05, vd - 0.05)
    ui.curX = IsoX(r, vx, vz)
    ui.curY = IsoY(r, vx, vz)
end sub
