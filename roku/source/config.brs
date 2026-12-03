' Neighborhood Lite: every tunable lives here. Units: tiles (1 tile = 1 metre), game minutes, dollars, need points
' (0..100). Colors are 0xRRGGBBAA for Draw2D. Layout patterned on kart_roku source/config.brs (source commit 235f725).
function GameConfig() as Object
    return {
        title: "Neighborhood Lite"
        screen: { w: 1280, h: 720 }

        ' Isometric projection: true 2:1. Sprites are pre-rendered at exactly this scale, so nothing is scaled at runtime.
        iso: { tileW: 96, tileH: 48, pxPerMetreUp: 58.79 }

        camera: {
            follow: 7.0         ' how fast the camera glides toward the cursor (1/s)
            deadX: 300          ' the camera only moves when the cursor leaves this box around the centre (px)
            deadY: 150
            marginTiles: 2      ' how far past the lot edge the camera may look
        }

        cursor: {
            tapPx: 32           ' a tap on the D-pad moves the cursor this far on screen (px; vertical moves are half)
            speed: 520          ' px per second while a direction is held
            repeatDelay: 0.28   ' seconds a key is held before it starts gliding
            pickRadius: 46      ' px: a neighbor this close to the cursor is under it
        }

        time: {
            speeds: [0, 1, 3, 10]   ' game minutes per real second at pause / 1 / 2 / 3
            startDay: 1             ' day 1 is a Monday
            startMinute: 420        ' 7:00 am
            maxStep: 0.5            ' the sim advances in steps of at most this many game minutes
            maxDt: 0.1              ' clamp long frames (seconds)
            days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        }

        needs: {
            ids: ["hunger", "energy", "bladder", "hygiene", "fun", "social", "comfort", "room"]
            labels: { hunger: "Hunger", energy: "Energy", bladder: "Bladder", hygiene: "Hygiene", fun: "Fun", social: "Social", comfort: "Comfort", room: "Room" }
            ' points lost per game hour
            decay: { hunger: 6.5, energy: 4.4, bladder: 9.5, hygiene: 4.0, fun: 6.5, social: 5.0, comfort: 6.0, room: 0 }
            sleepMult: { hunger: 0.45, energy: 0, bladder: 0.45, hygiene: 0.5, fun: 0, social: 0.3, comfort: 0, room: 0 }
            awayMult: 0.55      ' decay while at work
            start: 72           ' a new household's needs
            roomRate: 0.08      ' per minute, room drifts toward the score of the room you are in
            sitComfort: 0.25    ' comfort gained per minute on any seat (plus the seat's own comfort / 10)
        }

        room: { base: 35, perEnv: 3.5, perTile: 0.6, outdoors: 55, max: 100 }

        mood: {
            ' mood (-100..100) = weighted needs (centred on 50) + moodlets
            weights: { hunger: 1.2, energy: 1.1, bladder: 0.9, hygiene: 0.8, fun: 1.0, social: 0.9, comfort: 0.6, room: 0.5 }
            labels: [{ min: 55, text: "Radiant", color: &h3DBE7BFF }, { min: 20, text: "Happy", color: &h8BC34AFF }, { min: -10, text: "Fine", color: &hF2C14EFF }, { min: -45, text: "Tense", color: &hF08A4BFF }, { min: -101, text: "Miserable", color: &hE5484DFF }]
        }

        moodlets: {
            good_meal: { text: "Good meal", amount: 10, minutes: 240 }
            rested: { text: "Well rested", amount: 12, minutes: 360 }
            great_chat: { text: "Lovely chat", amount: 8, minutes: 180 }
            hugged: { text: "Hugged", amount: 10, minutes: 240 }
            kissed: { text: "Kissed", amount: 15, minutes: 300 }
            rejected: { text: "Turned down", amount: -12, minutes: 240 }
            passed_out: { text: "Passed out", amount: -20, minutes: 360 }
            accident: { text: "Embarrassed", amount: -18, minutes: 300 }
            fire_scare: { text: "Saw a fire", amount: -15, minutes: 240 }
            promoted: { text: "Promoted!", amount: 25, minutes: 720 }
            payday: { text: "Payday", amount: 6, minutes: 240 }
            starving: { text: "Starving", amount: -25, minutes: 60 }
            worked_out: { text: "Pumped", amount: 8, minutes: 180 }
        }

        autonomy: {
            enabled: true       ' default; the options menu toggles it
            idleMinutes: 3      ' an idle neighbor waits this long before free will picks something
            curve: 1.6          ' urgency = ((100 - need) / 100) ^ curve * urgencyMult: a full need asks for nothing
            urgencyMult: 10
            distPenalty: 0.05   ' score / (1 + tiles * this)
            topN: 3             ' choose among the best few, weighted by score
            minScore: 9         ' below this, wander or stand around
            socialBelow: 72     ' free will looks for company when social is under this
            socialAd: 60        ' what a chat advertises to free will
            fireAd: 400         ' how loudly a fire calls for help
            repairAd: 18
            wanderMinutes: 4
            nightFrom: 1290     ' 9:30 pm: sleep is what free will wants at night...
            nightTo: 420        ' ...until 7:00 am
            sleepNight: 1.8     ' sleep score multiplier at night
            sleepDay: 0.35      ' ...and by day (naps are fine, bedtime is not)
        }

        faint: { minutes: 120, energyGain: 0.25 }   ' passing out on zero energy
        walk: { tilesPerMinute: 2.2, maxPath: 400 }

        ' Interactions. gains: need points per game minute. minutes: how long. at: where it happens (front = stand
        ' facing the object, seat / bed / inside = on or in it, view = a seat facing it or the spot in front).
        ' until: stop early once this need reaches 99. anim: a pose from the sprite set. privacy: a frosted cloud.
        acts: {
            grab_snack: { label: "Grab a Snack", at: "front", minutes: 10, anim: "cook", gains: { hunger: 2.4 }, cost: 5 }
            have_quick_meal: { label: "Quick Meal", at: "front", minutes: 18, anim: "cook", gains: { hunger: 2.6 }, cost: 8, chain: "eat" }
            cook_meal: { label: "Cook Dinner", at: "front", minutes: 26, anim: "cook", gains: { hunger: 0 }, cost: 15, fire: true, chain: "eat", mood: "good_meal", stove: true }
            eat: { label: "Eat", at: "chair", minutes: 22, anim: "eat", gains: { hunger: 3.6 }, hidden: true, until: "hunger" }
            wash_hands: { label: "Wash Up", at: "front", minutes: 5, anim: "cook", gains: { hygiene: 3.0 } }
            wash_dishes: { label: "Wash Dishes", at: "front", minutes: 12, anim: "cook", gains: { hygiene: 0.5, room: 0.6 } }
            use_toilet: { label: "Use Toilet", at: "seat", minutes: 7, anim: "sit", gains: { bladder: 16 }, privacy: true, until: "bladder" }
            take_shower: { label: "Shower", at: "inside", minutes: 18, anim: "idle", gains: { hygiene: 6.0 }, privacy: true, until: "hygiene" }
            take_bath: { label: "Bath", at: "inside", minutes: 32, anim: "sleep", gains: { hygiene: 3.5, comfort: 2.0 }, privacy: true, until: "hygiene" }
            sleep: { label: "Sleep", at: "bed", minutes: 600, anim: "sleep", gains: { energy: 0.21, comfort: 0.3 }, until: "energy", mood: "rested", sleep: true }
            nap: { label: "Nap", at: "bed", minutes: 90, anim: "sleep", gains: { energy: 0.24, comfort: 0.3 }, until: "energy", sleep: true }
            sit: { label: "Sit", at: "seat", minutes: 40, anim: "sit", gains: { comfort: 1.6 }, until: "comfort" }
            watch_tv: { label: "Watch TV", at: "view", minutes: 75, anim: "sit", gains: { fun: 1.3, comfort: 0.5 }, until: "fun", screen: true }
            play_games: { label: "Play Games", at: "seat", minutes: 60, anim: "type", gains: { fun: 1.6 }, until: "fun" }
            browse_web: { label: "Browse the Web", at: "seat", minutes: 45, anim: "type", gains: { fun: 0.8, social: 0.25 } }
            find_job: { label: "Look for a Job", at: "seat", minutes: 30, anim: "type", gains: { fun: 0.1 }, job: true, noAuto: true }
            read_book: { label: "Read a Book", at: "front", minutes: 50, anim: "read", gains: { fun: 1.0, comfort: 0.2 } }
            listen_music: { label: "Listen to Music", at: "front", minutes: 40, anim: "idle", gains: { fun: 1.0 } }
            dance: { label: "Dance", at: "front", minutes: 35, anim: "dance", gains: { fun: 1.7, social: 0.3, energy: -0.2 } }
            paint: { label: "Paint", at: "front", minutes: 60, anim: "cook", gains: { fun: 1.4 } }
            play_instrument: { label: "Play Piano", at: "seat", minutes: 50, anim: "type", gains: { fun: 1.6 } }
            work_out: { label: "Work Out", at: "inside", minutes: 45, anim: "walk", gains: { fun: 0.6, energy: -0.6, hygiene: -0.5 }, mood: "worked_out" }
            put_out_fire: { label: "Put Out Fire!", at: "front", minutes: 6, anim: "wave", gains: { energy: -0.5 }, fireOnly: true }
            repair: { label: "Repair", at: "front", minutes: 30, anim: "cook", gains: { energy: -0.2, fun: -0.2 }, brokenOnly: true }
        }

        socials: {
            chat: { label: "Chat", minutes: 8, anim: "talk", social: 2.2, fun: 0.4, friend: 5, romance: 0, needFriend: -100, needRomance: -100, base: 0.85, mood: "great_chat" }
            joke: { label: "Tell a Joke", minutes: 5, anim: "talk", social: 2.0, fun: 1.6, friend: 6, romance: 0, needFriend: -100, needRomance: -100, base: 0.7 }
            hug: { label: "Hug", minutes: 3, anim: "hug", social: 4.0, fun: 0.5, friend: 7, romance: 3, needFriend: 25, needRomance: -100, base: 0.75, mood: "hugged" }
            kiss: { label: "Kiss", minutes: 3, anim: "hug", social: 4.5, fun: 1.0, friend: 4, romance: 9, needFriend: 20, needRomance: 30, base: 0.65, mood: "kissed" }
            failFriend: -6      ' relationship change when a social is turned down
            failRomance: -4
            friendMood: 0.004   ' acceptance chance + friendship * this + mood * moodWeight
            moodWeight: 0.002
            reach: 1            ' tiles apart while talking
        }
        social: { labels: [{ min: 70, text: "Best friends" }, { min: 40, text: "Good friends" }, { min: 10, text: "Friendly" }, { min: -20, text: "Acquaintances" }, { min: -101, text: "Not getting on" }] }

        cooking: {
            fireChance: 0.12    ' chance a meal catches fire (per cook)
            fireMinute: 0.6     ' ...at this share of the cook
            burnOutMinutes: 45  ' an untouched fire: the fire crew comes after this long
            crewFee: 250
            panicRadius: 6      ' neighbors this close drop what they are doing
        }
        breakdown: { chancePerUse: 0.015, repairFee: 0 }

        job: {
            carpoolLead: 50     ' the carpool pulls up this many minutes before the shift
            leaveBy: 10         ' ...and leaves this many minutes before the shift
            missPenalty: 25     ' performance lost for missing the car
            perfPerDay: 18      ' performance per shift at mood 0; + mood / 5
            promoteAt: 100
            days: [true, true, true, true, true, false, false]  ' Mon..Sun
            careers: {
                helpdesk: {
                    name: "Tech Support"
                    levels: [
                        { title: "Help Desk Trainee", pay: 160, start: 540, end: 1020 }
                        { title: "Support Agent", pay: 230, start: 540, end: 1020 }
                        { title: "Systems Fixer", pay: 320, start: 600, end: 1080 }
                        { title: "Network Wrangler", pay: 450, start: 600, end: 1080 }
                        { title: "Head of Gadgets", pay: 640, start: 660, end: 1080 }
                    ]
                }
            }
        }

        car: { driveMinutes: 6, distance: 16, dropMinutes: 3 }   ' the carpool: minutes to drive in or out, tiles it drives
        bills: { everyDays: 3, atMinute: 540, base: 60, rate: 0.03, lateText: "Not enough money for the bills!" }

        buy: {
            sellBack: 0.8       ' share of the price you get back when selling
            ' the buy catalog, in list order (ids from CatalogData())
            list: ["chair_dining", "chair_lounge", "sofa_2", "sofa_3", "table_dining_4", "table_coffee", "nightstand", "dresser", "desk_pc", "bed_single", "bed_double", "fridge_basic", "fridge_deluxe", "stove_basic", "counter_kitchen", "sink_kitchen", "trash_can", "toilet_basic", "sink_bathroom", "shower_stall", "bathtub", "tv_basic", "tv_flat", "stereo", "lamp_floor", "plant_floor", "bookshelf", "aquarium", "easel", "treadmill", "piano"]
            rows: 9             ' list rows on screen
        }

        household: {
            name: "Ashgrove"
            funds: 14000
            members: [
                { id: "n1", first: "Rosa", sprite: "a", job: "helpdesk", level: 0 }
                { id: "n2", first: "Theo", sprite: "b", job: "", level: 0 }
            ]
            rel: { friend: 45, romance: 35 }
        }

        lot: { w: 16, d: 16, name: "14 Larkspur Lane" }

        hud: {
            panel: &hFBF6EEF2, panelDark: &h2D3440E6, ink: &h2D3440FF, inkSoft: &h6B7280FF, accent: &h2A9D8FFF, gold: &hE9A23BFF
            barBg: &hE3DDD2FF, barHigh: &h52B788FF, barMid: &hE9C46AFF, barLow: &hE76F51FF
            toastSeconds: 5     ' notifications stay this long (real seconds)
            maxToasts: 4
        }

        walls: { mode: "cutaway", nearRadius: 3 }  ' cutaway | up | down; interior walls within nearRadius tiles in front of the cursor drop
        background: &h5E9A48FF
        fpsShown: false
        saveKey: "save1"
    }
end function

' Config sanity checks, reported at startup and by the unit tests.
function ValidateConfig(cfg as Object) as Object
    errs = []
    cat = CatalogData()
    for each id in cfg.buy.list
        if cat[id] = invalid then errs.Push("buy.list: unknown item " + id)
    end for
    for each id in cfg.acts
        a = cfg.acts[id]
        if a.minutes <= 0 then errs.Push("acts." + id + ": minutes must be > 0")
    end for
    if cfg.time.speeds.Count() <> 4 then errs.Push("time.speeds needs 4 entries")
    for each m in cfg.household.members
        if m.job <> "" and cfg.job.careers[m.job] = invalid then errs.Push("household: unknown career " + m.job)
    end for
    return errs
end function
