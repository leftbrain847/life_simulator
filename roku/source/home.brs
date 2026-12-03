' The lot: floor tiles, walls on tile edges (with doors and windows), furniture, rooms, the walk grid, paths and
' placement rules. Lot coordinates: x east, z south, tile (x, z) covers [x, x+1] x [z, z+1]. A horizontal edge
' "h x,z" runs from (x, z) to (x+1, z); a vertical edge "v x,z" runs from (x, z) to (x, z+1).
' Object rot r (0..3) turns the front from +z to [+z, +x, -z, -x][r]; (x, z) is the footprint's min corner.

function NewLot(w as Integer, d as Integer) as Object
    lot = { w: w, d: d, floor: [], house: [], room: [], walls: {}, objects: [], rugs: [], nextObj: 1, rooms: [] }
    for i = 0 to w * d - 1
        lot.floor.Push("grass" + ((i * 7 + (i \ w) * 3) mod 3).ToStr())
        lot.house.Push(false)
        lot.room.Push(0)
    end for
    return lot
end function

function EdgeKey(kind as String, x as Integer, z as Integer) as String
    return kind + x.ToStr() + "," + z.ToStr()
end function

sub SetFloor(lot as Object, x0 as Integer, z0 as Integer, x1 as Integer, z1 as Integer, kind as String, house as Boolean)
    for z = z0 to z1 - 1
        for x = x0 to x1 - 1
            lot.floor[z * lot.w + x] = kind
            lot.house[z * lot.w + x] = house
        end for
    end for
end sub

' A straight wall from (x0, z0) to (x1, z1) along one axis, one piece per tile edge.
sub AddWall(lot as Object, x0 as Integer, z0 as Integer, x1 as Integer, z1 as Integer)
    if z0 = z1 then
        for x = x0 to x1 - 1
            lot.walls[EdgeKey("h", x, z0)] = "wall"
        end for
    else
        for z = z0 to z1 - 1
            lot.walls[EdgeKey("v", x0, z)] = "wall"
        end for
    end if
end sub

sub SetOpening(lot as Object, key as String, kind as String)
    if lot.walls.DoesExist(key) then lot.walls[key] = kind
end sub

function AddObject(lot as Object, item as String, x as Integer, z as Integer, rot as Integer) as Object
    o = { id: "o" + lot.nextObj.ToStr(), item: item, x: x, z: z, rot: rot, fire: false, broken: false, on: false, user: "", fireAt: 0 }
    lot.nextObj = lot.nextObj + 1
    lot.objects.Push(o)
    return o
end function

' The furnished starter home: bedroom, bathroom, kitchen, an open living and dining room, a yard and the street.
function StarterLot(cfg as Object) as Object
    lot = NewLot(cfg.lot.w, cfg.lot.d)
    lot.name = cfg.lot.name
    SetFloor(lot, 2, 2, 7, 6, "carpet", true)
    SetFloor(lot, 7, 2, 10, 6, "bath", true)
    SetFloor(lot, 10, 2, 14, 6, "kitchen", true)
    SetFloor(lot, 2, 6, 14, 11, "oak", true)
    SetFloor(lot, 6, 11, 7, 13, "patio", false)
    SetFloor(lot, 0, 13, lot.w, 14, "sidewalk", false)
    SetFloor(lot, 0, 14, lot.w, lot.d, "road", false)
    AddWall(lot, 2, 2, 14, 2)
    AddWall(lot, 2, 11, 14, 11)
    AddWall(lot, 2, 2, 2, 11)
    AddWall(lot, 14, 2, 14, 11)
    AddWall(lot, 2, 6, 10, 6)
    AddWall(lot, 7, 2, 7, 6)
    AddWall(lot, 10, 2, 10, 6)
    SetOpening(lot, "h6,11", "door")
    SetOpening(lot, "h6,6", "door")
    SetOpening(lot, "h8,6", "door")
    for each k in ["h3,11", "h4,11", "h10,11", "h11,11", "h12,11", "h4,2", "h5,2", "h11,2", "v2,8", "v2,3", "v14,8", "v14,4", "h8,2"]
        SetOpening(lot, k, "window")
    end for
    ' bedroom
    AddObject(lot, "bed_double", 2, 2, 0)
    AddObject(lot, "nightstand", 4, 2, 0)
    AddObject(lot, "dresser", 5, 2, 0)
    AddObject(lot, "lamp_floor", 6, 4, 0)
    ' bathroom
    AddObject(lot, "toilet_basic", 7, 2, 0)
    AddObject(lot, "sink_bathroom", 8, 2, 0)
    AddObject(lot, "shower_stall", 9, 2, 0)
    AddObject(lot, "trash_can", 9, 5, 2)
    ' kitchen
    AddObject(lot, "fridge_basic", 10, 2, 0)
    AddObject(lot, "counter_kitchen", 11, 2, 0)
    AddObject(lot, "stove_basic", 12, 2, 0)
    AddObject(lot, "sink_kitchen", 13, 2, 0)
    ' dining
    AddObject(lot, "table_dining_4", 11, 7, 0)
    AddObject(lot, "chair_dining", 11, 6, 0)
    AddObject(lot, "chair_dining", 12, 6, 0)
    AddObject(lot, "chair_dining", 11, 8, 2)
    AddObject(lot, "chair_dining", 12, 8, 2)
    ' living room
    AddObject(lot, "plant_floor", 2, 6, 0)
    AddObject(lot, "tv_flat", 3, 6, 0)
    AddObject(lot, "bookshelf", 5, 6, 0)
    AddObject(lot, "table_coffee", 3, 7, 0)
    AddObject(lot, "sofa_3", 2, 9, 2)
    AddObject(lot, "desk_pc", 8, 9, 2)
    AddObject(lot, "stereo", 13, 10, 3)
    AddObject(lot, "easel", 9, 7, 3)
    lot.rugs.Push({ item: "rug_rect", x: 2, z: 7, rot: 0 })
    ' yard
    lot.props = [{ kind: "tree", x: 0, z: 3 }, { kind: "tree", x: 15, z: 6 }, { kind: "tree", x: 0, z: 10 }, { kind: "bush", x: 1, z: 12 }, { kind: "bush", x: 14, z: 12 }, { kind: "bush", x: 15, z: 11 }, { kind: "bush", x: 1, z: 6 }, { kind: "mailbox", x: 5, z: 12 }]
    lot.curb = { x: 6, z: 13 }
    RebuildLot(lot, CatalogData(), cfg)
    return lot
end function

' Footprint of a placed object: { x, z, w, d } in tiles.
function Footprint(cat as Object, o as Object) as Object
    it = cat[o.item]
    w = it.w
    d = it.d
    if o.rot mod 2 = 1 then
        w = it.d
        d = it.w
    end if
    return { x: o.x, z: o.z, w: w, d: d }
end function

' A point in an item's rot-0 frame (metres from its min corner) -> lot coordinates.
function LocalToLot(it as Object, o as Object, lx as Float, lz as Float) as Object
    r = o.rot
    if r = 0 then return { x: o.x + lx, z: o.z + lz }
    if r = 1 then return { x: o.x + lz, z: o.z + it.w - lx }
    if r = 2 then return { x: o.x + it.w - lx, z: o.z + it.d - lz }
    return { x: o.x + it.d - lz, z: o.z + lx }
end function

' Where a neighbor stands or sits to use object o: [{ x, z, face, kind, inside }] in lot coordinates.
' Table spots that need a chair are left out (eating finds a chair on its own).
function ObjectSpots(cat as Object, o as Object) as Object
    it = cat[o.item]
    fp = Footprint(cat, o)
    out = []
    for each s in it.spots
        p = LocalToLot(it, o, s.x, s.z)
        inside = p.x >= fp.x and p.x < fp.x + fp.w and p.z >= fp.z and p.z < fp.z + fp.d
        if not (s.kind = "sit" and not inside) then
            out.Push({ x: p.x, z: p.z, face: (s.face + o.rot) mod 4, kind: s.kind, inside: inside })
        end if
    end for
    return out
end function

' Recompute occupancy, rooms and room scores after the furniture or walls change.
sub RebuildLot(lot as Object, cat as Object, cfg as Object)
    occ = []
    for i = 0 to lot.w * lot.d - 1
        occ.Push(-1)
    end for
    for k = 0 to lot.objects.Count() - 1
        o = lot.objects[k]
        if cat[o.item].blocks then
            fp = Footprint(cat, o)
            for z = fp.z to fp.z + fp.d - 1
                for x = fp.x to fp.x + fp.w - 1
                    if x >= 0 and z >= 0 and x < lot.w and z < lot.d then occ[z * lot.w + x] = k
                end for
            end for
        end if
    end for
    if lot.props <> invalid then
        for each p in lot.props
            occ[p.z * lot.w + p.x] = -2
        end for
    end if
    lot.occ = occ
    ' rooms: flood fill house tiles; any wall piece (door or not) separates rooms
    for i = 0 to lot.w * lot.d - 1
        lot.room[i] = 0
    end for
    lot.rooms = [{ tiles: 0, env: 0, score: cfg.room.outdoors, kind: "yard" }]
    for i = 0 to lot.w * lot.d - 1
        if lot.house[i] and lot.room[i] = 0 then
            id = lot.rooms.Count()
            rm = { tiles: 0, env: 0, score: 0, kind: lot.floor[i] }
            lot.rooms.Push(rm)
            stack = [i]
            lot.room[i] = id
            while stack.Count() > 0
                t = stack.Pop()
                rm.tiles = rm.tiles + 1
                x = t mod lot.w
                z = t \ lot.w
                for each n in [[1, 0], [-1, 0], [0, 1], [0, -1]]
                    nx = x + n[0]
                    nz = z + n[1]
                    if nx >= 0 and nz >= 0 and nx < lot.w and nz < lot.d then
                        j = nz * lot.w + nx
                        if lot.house[j] and lot.room[j] = 0 and WallBetween(lot, x, z, nx, nz) = "" then
                            lot.room[j] = id
                            stack.Push(j)
                        end if
                    end if
                end for
            end while
        end if
    end for
    for each o in lot.objects
        fp = Footprint(cat, o)
        r = lot.room[fp.z * lot.w + fp.x]
        lot.rooms[r].env = lot.rooms[r].env + cat[o.item].env
    end for
    for r = 1 to lot.rooms.Count() - 1
        rm = lot.rooms[r]
        s = cfg.room.base + rm.env * cfg.room.perEnv + rm.tiles * cfg.room.perTile
        if s > cfg.room.max then s = cfg.room.max
        rm.score = s
    end for
end sub

' The wall piece kind ("wall", "door", "window") on the edge between two neighbouring tiles, or "".
function WallBetween(lot as Object, x as Integer, z as Integer, nx as Integer, nz as Integer) as String
    if nx <> x then
        ex = x
        if nx > x then ex = nx
        k = EdgeKey("v", ex, z)
    else
        ez = z
        if nz > z then ez = nz
        k = EdgeKey("h", x, ez)
    end if
    v = lot.walls[k]
    if v = invalid then return ""
    return v
end function

function InLot(lot as Object, x as Integer, z as Integer) as Boolean
    return x >= 0 and z >= 0 and x < lot.w and z < lot.d
end function

function Walkable(lot as Object, x as Integer, z as Integer) as Boolean
    if not InLot(lot, x, z) then return false
    return lot.occ[z * lot.w + x] = -1
end function

' Can a neighbor step from tile (x, z) to the 4-neighbour (nx, nz)?
function CanStep(lot as Object, x as Integer, z as Integer, nx as Integer, nz as Integer) as Boolean
    if not Walkable(lot, nx, nz) then return false
    w = WallBetween(lot, x, z, nx, nz)
    return w = "" or w = "door"
end function

' A* over the tile grid (4 neighbours). Returns the tiles to walk through after the start, [] if already there,
' or invalid if there is no way.
function FindPath(lot as Object, sx as Integer, sz as Integer, tx as Integer, tz as Integer, maxNodes as Integer) as Dynamic
    if sx = tx and sz = tz then return []
    if not InLot(lot, tx, tz) then return invalid
    w = lot.w
    start = sz * w + sx
    goal = tz * w + tx
    g = {}
    came = {}
    g[start.ToStr()] = 0
    open = [{ i: start, f: Abs(sx - tx) + Abs(sz - tz) }]
    closed = {}
    n = 0
    while open.Count() > 0 and n < maxNodes
        ' pop the lowest f (open lists stay small on a 16x16 lot)
        best = 0
        for k = 1 to open.Count() - 1
            if open[k].f < open[best].f then best = k
        end for
        cur = open[best].i
        open.Delete(best)
        ck = cur.ToStr()
        if not closed.DoesExist(ck) then
            closed[ck] = true
            n = n + 1
            if cur = goal then
                path = []
                while cur <> start
                    path.Unshift([cur mod w, cur \ w])
                    cur = came[cur.ToStr()]
                end while
                return path
            end if
            x = cur mod w
            z = cur \ w
            for each d in [[1, 0], [-1, 0], [0, 1], [0, -1]]
                nx = x + d[0]
                nz = z + d[1]
                if CanStep(lot, x, z, nx, nz) or (nx = tx and nz = tz and InLot(lot, nx, nz) and StepThroughWall(lot, x, z, nx, nz)) then
                    ni = nz * w + nx
                    nk = ni.ToStr()
                    ng = g[ck] + 1
                    if not closed.DoesExist(nk) and (g[nk] = invalid or ng < g[nk]) then
                        g[nk] = ng
                        came[nk] = cur
                        open.Push({ i: ni, f: ng + Abs(nx - tx) + Abs(nz - tz) })
                    end if
                end if
            end for
        end if
    end while
    return invalid
end function

' The goal tile may hold furniture (a seat, a bed, a shower); it is only entered from a walkable tile, never
' through a wall.
function StepThroughWall(lot as Object, x as Integer, z as Integer, nx as Integer, nz as Integer) as Boolean
    w = WallBetween(lot, x, z, nx, nz)
    return w = "" or w = "door"
end function

' Placement check for buy mode. ignore: an object id to leave out (moving an object). Returns { ok, reason }.
function CanPlace(lot as Object, cat as Object, item as String, x as Integer, z as Integer, rot as Integer, ignore as String) as Object
    probe = { item: item, x: x, z: z, rot: rot }
    fp = Footprint(cat, probe)
    if fp.x < 0 or fp.z < 0 or fp.x + fp.w > lot.w or fp.z + fp.d > lot.d then return { ok: false, reason: "Off the lot" }
    for zz = fp.z to fp.z + fp.d - 1
        for xx = fp.x to fp.x + fp.w - 1
            f = lot.floor[zz * lot.w + xx]
            if f = "road" or f = "sidewalk" then return { ok: false, reason: "Not on the street" }
            k = lot.occ[zz * lot.w + xx]
            if k = -2 then return { ok: false, reason: "Something is in the way" }
            if k >= 0 then
                if lot.objects[k].id <> ignore then return { ok: false, reason: "Something is in the way" }
            end if
            if xx + 1 < fp.x + fp.w and WallBetween(lot, xx, zz, xx + 1, zz) <> "" then return { ok: false, reason: "A wall is in the way" }
            if zz + 1 < fp.z + fp.d and WallBetween(lot, xx, zz, xx, zz + 1) <> "" then return { ok: false, reason: "A wall is in the way" }
        end for
    end for
    ' keep the use spots reachable: at least one stand spot (or a tile next to the footprint) must be walkable
    spots = ObjectSpots(cat, probe)
    if spots.Count() > 0 then
        ok = false
        for each s in spots
            if not s.inside then
                sx = Int(s.x)
                sz = Int(s.z)
                if InLot(lot, sx, sz) then
                    k = lot.occ[sz * lot.w + sx]
                    inFp = sx >= fp.x and sx < fp.x + fp.w and sz >= fp.z and sz < fp.z + fp.d
                    if (k = -1 or (k >= 0 and lot.objects[k].id = ignore)) and not inFp then ok = true
                end if
            else
                ok = true
            end if
        end for
        if not ok then return { ok: false, reason: "Its front is blocked" }
    end if
    return { ok: true, reason: "" }
end function

function ObjectById(lot as Object, id as String) as Dynamic
    for each o in lot.objects
        if o.id = id then return o
    end for
    return invalid
end function

' The object whose footprint covers tile (x, z), or invalid.
function ObjectAt(lot as Object, cat as Object, x as Integer, z as Integer) as Dynamic
    if not InLot(lot, x, z) then return invalid
    for each o in lot.objects
        fp = Footprint(cat, o)
        if x >= fp.x and x < fp.x + fp.w and z >= fp.z and z < fp.z + fp.d then return o
    end for
    return invalid
end function

function LotValue(lot as Object, cat as Object) as Integer
    v = 0
    for each o in lot.objects
        v = v + cat[o.item].price
    end for
    return v
end function
