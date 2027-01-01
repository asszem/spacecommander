# Vim Commander command reference

Type a command in the Command Input and press **Enter**. Commands and shortcuts start with a capital letter. Input is case-insensitive. **Tab** and **Shift+Tab** highlight the next or previous suggestion without changing your input or preview. **Space** or **Enter** accepts the highlighted choice without executing it. Press **Escape** to cancel browsing, or keep typing to dismiss the highlight. Outside the command palette, the recipient picker and Visual mode keep their own Tab behavior. Press **Enter** directly after a shortcut or an unambiguous command prefix. Required arguments still apply. Explicit shortcuts take priority.

**Game Setup → Enable Insert Mode** defaults to on. The browser and saved games remember this setting. The input placeholder shows the current mode.

- **Insert mode** accepts normal commands. Press **Escape** to go up one level. Use **Tab** to cycle choices and **Space** to accept one. Press **Escape** on empty input or type lowercase `jk` to enter Visual mode. The latter sets your draft aside. **Shift+Escape** clears the draft. Escape still dismisses dialogs and cancels the recipient picker.
- **Visual mode** shares the cursor with Insert mode. It starts on your first ship and stays on the same hex across mode changes. The crosshair is faint in Insert mode. In Visual mode, the crosshair immediately follows the hovered hex and clears the visual search, keeping the saved command draft intact. In Insert mode, moving the mouse over a hex, plotting a route or aiming moves the crosshair. `jk` uses that latest position, even if the pointer has left the board. Clicking a ship selects it, returning you to Insert mode from Visual mode. Existing targeting controls still apply inside commands. Move left, down, up and right with **h**, **j**, **k** and **l**. Type `s`, `c` or `o` for ships, contacts or objects, then narrow the search with an ID or name. Examples include `s1`, `Contact 2`, `o3` and `S Orion`. Start names beginning with a movement key or `i` with their type prefix. **Escape** clears the search. **Tab** fills a locked ID.
- Use the **numpad** in Visual mode or with an empty crew-channel input in Insert mode. **4/6** move left/right, **8/2** move up/down and **7/9/1/3** move diagonally. **Numpad 5** selects the object under the crosshair without sending an order. The top number row always types digits. Existing route and weapon controls still apply inside commands. Keyboard movement uses the same hex ripple as mouse hover.
- **Enter** on a locked object returns to Insert mode with its ID in the crew channel. It does not send an order. **i** resumes your original draft and channel.
- Turn **Enable Insert Mode** off for classic input. In classic mode `jk` is ordinary text, **Escape** goes back one level and a quick double Escape clears the draft.

Use Vim commands at the start of the input, including in direct channels. `:source` (shortest prefix `:s`) restarts the scenario at its starting layout and waits for START! `:w` (`:write`) opens Save game and `:e` (`:edit`) opens Load game. `:q` (`:quit`) always warns that the game is unsaved, even after saving. `:q!` (`:quit!`) immediately discards the current game and opens New Game setup. Enter accepts prefixes such as `:wr` and `:qu!`. Tab previews the word. Space accepts it and never adds `!`.

The bottom bar follows the current ship or group address, including direct channels. A single ship shows its hex. Groups and multiselections show the ship count and combined hull, shield, energy and laser charge. **Mixed** means the ships have different activities. Use **Status** for individual details and queued orders.

The preview separates command levels with › and wraps to three lines before scrolling. Blue underlined letters show command shortcuts. Gold marks values such as headings, distances and names. Ship IDs keep their map colors. The Command Panel Assistant gives command details in a pinned bubble below the chat log. Under **Game Setup → Game options**, turn off **Show Command Panel Assistant** to hide the bubble while keeping previews and suggestions. This setting defaults to on and is saved in the browser and game files. Messages move up as needed when it grows and stay in place when it shrinks. The preview sits directly above the suggestions and input. Long lists and reports scroll within their rows. A ship or group ID alone shows the available commands in the assistant. Status is the first option and appears in the preview only when selected explicitly. The green **ENTER: EXECUTE** hint glows on the right inside the input field when the draft is ready, even if optional choices remain. Holding Shift changes the hint to **SHIFT-ENTER: QUEUE**. The **Preserve last command** switch below the cards in **Game Setup** is on by default and saved in this browser. When on, **Enter** sends a ship or group order and goes back one level. For example, `S1NTE2` returns to `S1NT`. When off, submitting an order clears the input. Completed batches, alert replies and global commands clear the draft. **Shift+Enter** queues a movement or weapon order and clears the input. On other complete commands it submits and clears. **Shift+Escape** clears the entire draft without sending. In classic mode, two quick presses of **Escape** do the same. The first press goes back immediately. Both presses keep focus in the command input. Holding Escape does not count as a second press. Set `doubleEscapeMs` in `configuration/controls.json` to a positive whole number of milliseconds (default 200).

Your orders appear on the right of the chat log and incoming messages on the left. Amber marks alerts that need a reply. Select the sender to inspect an alert or use the reply buttons. Ship status starts with position, energy, hull, shield and speed. Group status shows combined reserves. Long reports open at the top.

Orders take effect immediately. Your message appears first as a spoken order with highlighted actions, recipients and values. For example, `S1NTE2` reads “Ship1, travel 2 hexes east.” Each order in a batch gets its own line. Chat displays `S1` as `Ship1` and `C1` as `Contact1`. Compact commands such as `S1NQ1E`, help examples and recalled input retain their original shortcuts. Animated dots show who is typing until the reply arrives at the bottom of the chat. In `configuration/presentation.json`, `shipReplyDelayMs` sets the random typing time for ships, group commanders and the First Officer in real milliseconds, even while paused. Each crew receives replies in order, with a fresh typing delay between messages even from the same officer. For an active personal shot, the tactical officer waits for the outcome and reports the shot, damage, destruction and remaining charge together. Held and queued shots still receive queue instructions. If you repeat an order while an identical reply is pending, the typing delay restarts and the replies arrive separately. Alerts and system notices remain immediate. `chatScrollMs` sets the duration of chat scrolling and message entrances. Smaller values are faster. Zero or reduced motion disables animation.

Press **Space twice** at the end of an addressed draft to open **Switch command target**. The original draft stays visible above the recipient search in the input box. Suggestions omit current recipients. Type a ship or group ID or a unique name, or cycle matches with Tab and Shift+Tab. Enter confirms the switch without executing. Escape restores the original draft. For example, switch `S1 Navigation Travel East 2` to `G2` to get `G2 Navigation Travel East 2`. Only the last order in a batch changes. In direct communication the channel changes with the recipient.

**Escape** goes back one level in the current draft. In classic mode, pressing Escape on empty input keeps the command field focused. At a command menu, **Enter** selects the first subcommand. When the hint says **Esc/Enter Back**, Enter goes back without submitting anything. For example, `S1 Navigation Travel` returns to `S1 Navigation`, then `S1`, then an empty input. Compact shortcuts work the same way. Earlier orders in a batch stay intact. After Up or Down recalls a command, Escape steps back through that command. For example, `S1 NT E 2` becomes `S1 NT`.

Command Details lists a ship’s groups by ID and name only on initial selection and under Management. Navigation explains the current action and shows examples to type at that level. It also explains the current menu and the option highlighted with Tab. When Enter returns to a parent command, the panel immediately explains that command. The order acknowledgement stays in chat. With **Preserve last command** off, submitting an order restores the current channel’s opening guidance. With it on, a cleared draft shows the result or points to a longer report in chat. Start a new command or press Shift+Escape to clear the confirmation. An order can still be waiting in a queue after submission.

The tables pair short inputs with their expanded meaning. Substitute live ship IDs (`S1`), contacts (`C1`), group IDs (`G1`), hex IDs (`H3`), asteroid IDs (`O1`) and active alert IDs (`A1`). Spaces and hyphens can separate command tokens. Keep names and multi-digit numbers intact.

## Command Aliases

Type a **space immediately before an alias**. For example, type `S1` and press **Space** to see available aliases. Aliases appear in uppercase, such as `H=NTH`. Tab cycles through them. Enter expands an alias that needs more input, such as `S1 H` to `S1NTH`. Enter submits a complete order immediately. `S1 F` uses alias F. `S1F` keeps its ordinary meaning. In a direct ship channel, omit the ship ID and start with Space.

| Input | Effect |
| --- | --- |
| `S1 H42` | Default H travels to hex 42 (`S1NTH42`). |
| `S1 F` | Default F opens Fire › Full › Target (`S1WFFT`). |
| `S1 FC1` | Fire at visible contact C1 with full stored charge (`S1WFFTC1`). |
| `s1ntt :alias f` | Preview `Create alias F=NTT`. Enter replaces F with NTT without issuing an order. |
| `S2 F` | With that override, open Travel › Target (`S2NTT`). |
| `:alias` | List this crew’s aliases and expansions. |
| `:alias remove F` | Delete F. Removing an override leaves the alias unset. |

Navigation and aiming bring up the grid. It fades after a brief pause between commands. Spectator mode hides the grid and numbers. H shows hex numbers for human players. While watching an AI player, hex numbers stay hidden and the overlay shortcuts leave your preference unchanged. To fire at a hex, use `S1WFH42`. Group travel policies still apply. Use `S1H` or `S1 Help` for Help while the default H alias is active.

Custom aliases work inside commands too. For example, `S1H :alias X` stores H. Then `S1NT X42` expands to `S1NTH42`. With F set to WFFT, `S1WF F` expands to `S1WFWFFT`, which is invalid and cannot execute. The parser checks the expanded command and still requires all arguments. History records the expanded order.

Use case-insensitive letters for alias names. Type the exact name or use Tab then Space to complete it. A number or target ID may immediately follow it. The longest matching alias wins. Expansion happens once. The management commands support prefixes such as `:a`, `:ali` and `:alias rem F`. Each crew’s aliases, including deletions, travel with the game save. New games and older saves without aliases start with H and F.

## Prefix matching

Every command and nested subcommand accepts its shortcut, every unambiguous prefix and the full label. This rule also applies to new and updated commands. Use any capitalization and press **Enter** without first pressing Tab. The same matching rules apply in direct channels.

- `g1c`, `G1Co`, `g1com` and `G1 Comm` open the same group channel.
- `S1 Nav Tra Dir NW 2` and `S1NTDNW2` travel northwest two hexes. `S1NQu2Del` deletes the second navigation order.
- Explicit shortcuts and complete words take priority. For example, `G1MA` means Management Add. Use `G1 Man` for the Management menu. `G1NRe` can mean Resume or Recalculate route. Use `R` or `Rc` to choose.
- When a prefix has several meanings, the preview offers matching choices. Type more letters or use Tab then Space. Separate tokens with spaces if they overlap. For example, `DirectionW` means Direction West. Use `Dir NW` for northwest. Keep a space before a name after an abbreviated Name command, as in `S1 M Na Anna`. The shortcut `S1MNAnna` preserves the full name.

## Watching and taking command

The player row above chat stays available in direct channels. Select a name to watch its private channel and current draft. A dot marks unread alerts. Players without ships have dimmed, disabled name buttons until a ship returns. Their histories and mode buttons remain available. **Alt+P** focuses the active name, the first available name or a mode button if the field is empty. Use **Tab** to move between names and mode buttons and **Space** or **Enter** to activate one.

The brain means Human and the robot means AI. The mode button works independently of the placement tool and the watched crew. AI input is read-only. Switch to Human to cancel unfinished AI typing and restore your protected draft and channel if still valid. Committed orders continue. **Inspector** opens a read-only summary of this crew’s activity and intended order. AI players use their own gameplay commands and cannot change players, rename players or operate playback.

Starting play requires at least one ship on the board. Each player can have 0–15 ships. While paused, drafts remain editable for humans. Resume before sending or queuing orders, including replies and batches ending in Execute. Both **Shift+Space** and **Numpad Enter** preserve the draft. Resume does not submit it. AI resumes from its remaining delay. See [AI matches](ai-matches.md) for replay instructions.

## Game Setup

**Game Setup** pauses live play. Click **Game Setup** again to close the panel and keep the game paused. **New Game** opens setup with an empty map and restores all default player names. All four players are enabled. Setup shows every ship’s own S-number in its owner’s color. After leaving setup, other crews’ ships return to C-numbers. Select a player card or **Asteroids**. Left-click a free hex to place, or right-click any ship or asteroid to remove it regardless of the selected card. Hold the left or right button while moving to keep placing or removing objects. Starting a left drag on an object moves only that object. Click a player’s color to reveal available swatches. Click a swatch to confirm the color, or browse with the arrow keys and press Enter. Escape or clicking away keeps the current color. The cursor shows the selected ship or asteroid. Drag any object to a free hex, regardless of the selected card. This also moves its restart position. Ship placement does not switch the active crew.

Use **Tab** to move between controls and **Space** to select a tool. Tab to the map and use the arrow keys to move the preview. Press **Enter** on an empty hex to place, or on an object to pick it up. Press **Enter** again to drop or **Escape** to cancel the move. **Delete** removes the object under the cursor. Hex numbers are hidden during setup. Gameplay shortcuts are suspended. Select the glowing **Resume** button to close setup and play. **Escape** returns to the command field without resuming. The XO confirms the game is paused. Use **Resume**, **Shift+Space** or **Numpad Enter** to continue.

## Players and contacts

With multiple players, type `Player` followed by a name. The root shortcut is **P**. Both `pAnna` and `P Anna` switch to Anna. Tab and Shift+Tab cycle matching names. Matching ignores case, accepts a unique prefix and gives the full name priority. An ambiguous or missing name leaves you in the same crew.

| Standalone command | Effect |
| --- | --- |
| `Player Anna` | Switch to Anna. The clock keeps its current state. |
| `Player Anna Maria rename` | Rename the active player to Anna Maria. This never switches players. |

A trailing prefix of `rename` (such as `ren`) renames the active player if the entire input after Player does not match an existing player name or name prefix. Player names must be 3–12 characters long and can include spaces and accents. Choose a unique name and color. Omit commas, exclamation marks and the final word `rename` in names. Send Player commands separately from orders and Execute.

Each crew has its own S, G and A numbers, named ships and groups, history and alert replies. `XO`, `G list` and `G1MAA` only see your fleet. Selecting another tab parks your draft and restores that crew’s input. The Player command itself clears after submission. Other crews keep flying. The Crew channel header shows the current player’s name and portrait. **Kavics** toggles between ship icons and each owner’s portrait. Reading a channel leaves unanswered alerts open.

Type **Contact** or **C** to list other players by name. A unique prefix such as `cand` immediately shows András’s contact IDs. Enter expands it to `Contact András`. If several names match, choose one with Tab and Space. For example, `Contact András` might suggest `C1` and `C3`. This lookup issues no orders.

The map pointer is visible when paused and hidden during playback. In the crew channel, hover over a ship, contact or asteroid to put its ID in the command field. Move across empty space to keep the selection, or hover over another object to replace a single ID. Continue typing immediately, for example `NTE2` after selecting `S1`. Hover leaves commands, multi-ship selections, recipient searches and direct channels untouched. Selection and hover ripples also work while paused. Other grid lights stay frozen.

Type **O** once to show asteroid IDs on the map. They stay visible while you complete the object ID. Press **Esc** to back out of the object command and hide the labels. Type `O1` to highlight asteroid O1 and see its hex and remaining hull in the status bar. Enter keeps it selected. Tab cycles matching live IDs. `Obj1` and `Object 1` work too, including in direct channels. Click an asteroid with an empty crew command to select it.

Foreign ships appear as stable contacts in their owner's color. A ship you see as C1 could be its owner's S1. Travel, Follow and Fire accept contacts. Select a contact on the map, type its ID or choose it with Contact to see sensor readings for free energy and stored weapon charge. These readings also appear when targeting a contact. `S1NTC1` records the contact’s current hex. `G1NFC1` tracks it as it moves. Use `S1NFC12` for compact entry. You cannot command a contact, inspect its private status or add it to a group. A lost contact’s number stays reserved until **New Game**.

## Command history

With an empty input, **Up** and **Down** cycle through the current player’s history. Type just a ship or group selector to limit recall to that recipient. Browsing continues until you edit or dismiss the recalled command. Deeper commands disable recall so the arrows remain available for plotting.

- `:history` opens a scrollable list, newest first. Close it with **Escape**, **X** or the close button.
- `S1 :history` and `G1:history` show only that recipient’s commands. In a single ship or group channel, `:history` uses that channel.
- `:history clear` erases the current player’s command history at root. `S1 :history clear` and `G1 :history clear` erase only matching entries. Mixed batches and other players’ histories are preserved. Chat and order queues are unaffected.
- **Tab** then **Space** completes `:` to `:history` and `:history c` to `:history clear`. Enter accepts mixed case and unambiguous prefixes, including `:h`, `:hist cl` and `:hc`. History commands are not recorded.

## Command Panel terminology

The **Command Panel** is the area below the Crew channel where you enter and review orders.

| UI element | What it shows |
| --- | --- |
| **Command Preview** | Green text showing the expanded command recognized so far. |
| **Suggestions** | Available commands, parameters and completion hints. |
| **Command Details** | Information in the pinned Command Panel Assistant bubble, including order effects, warnings and active alerts. |
| **Command Input** | The editable field where you type orders. |
| **Alert Badge** | A yellow label in Command Details showing an active alert ID. A group alert badge identifies the group. |

## Command hierarchy

Press Enter on a live address for Status. From `S1N`, press Enter twice for **Travel › Hex**, then supply the hex number. From `S1W`, press Enter three times for **Fire › Full › Target**, then choose the target. Enter never chooses a target ID or resolves an ambiguous prefix. The same paths work with G1. Only available choices appear.

| Selection | Shortcut | Next actions in order |
| --- | --- | --- |
| Status | S | Inspect the ship or group and active alerts |
| Navigation | N | Travel T, Follow F, Patrol P, Stop S, Resume R, Queue Q, Recalculate route Rc (group) |
| Weapons | W | Fire F, Charge C, Discharge D, Queue Q |
| Management | M | Groups have Add A, Remove R, Combine C, Disband D and Name N. Ships have Name N, Add to group A or Transfer to group T and Leave group L when grouped. |
| Weapons Fire | WF | Power P (optional label), then Target T or Hex H |
| Follow and Fire | FF | Follow a target and attempt one shot. Optionally add Power and Focus. |
| Help | H | Commands for this selection |
| Comm | C | Open a direct channel to selected ships or one existing group |
| Close | C | Return to the crew channel from a direct channel |

### Direct ship and group communication

Enter `S1C` or `Ship 1 Comm` to open S1’s channel. The tinted chat shows your exchanges with S1 and its individual alerts. Other messages remain in crew history. Type orders without the ship ID, for example `NTNE3`, `WC10` or `S`. Each order in a batch goes to S1. Other ships can still be targets. Fleet, group and player commands are unavailable. `H` shows ship help. Enter any prefix of `Close` to return (`C`, `Cl`, `Clo`, `Clos` or `Close`). Changing players, resetting or losing the ship also ends the channel.

Enter `S1S2C`, `S1,S2Co`, `S1 S2 Com` or `Ship 1 Ship 2 Comm` for a shared channel. Each order goes to the same selection until you type `Close` or a selected ship becomes unavailable. For example, `NTW,NTE` orders both ships west and then east. This does not create a group. The map shows group IDs directly under your grouped ships’ IDs. Your chat messages show your player name.

Use `G1S` for group members, total firepower (stored charge on working lasers), combined energy, shields and hull, group navigation and the number of group weapon orders. Use `S1S` for an individual report.

Enter `G1C` or `Group 1 Comm` to speak to the G1 commander. The channel shows only exchanges with that group and its alerts. Use `S` for group status, `NTNE3` for group travel or `MAS2` to add S2. You can rename the group without leaving the channel. Disbanding it returns you to crew chat. The same Close shortcuts work in both channels.

At the root, use `GL` to list groups, `XO` for fleet status, `XOH` for the guide or `XO Help Navigation` for a topic. Use `A1` for an alert. `H` toggles hex numbers and `HS1NT42` shows them temporarily. Alt+H and Alt+X toggle the same display. Press **Shift+Space** or **Numpad Enter** to start, pause or resume even while typing. Regular **Enter** still submits the draft. Plain Space never toggles playback. A white border surrounds the screen while paused. `E` resumes. Separate orders with commas and put Execute last, as in `S1NTE3,S1WCMax,E`. An invalid part blocks submission.

### Navigation

Two blue strands twist toward the destination for as long as the route is displayed. Changing the route fades the previous wave in place. Pausing freezes the wave, and reduced motion disables it. When you enter a hex number for Travel, Patrol or Fire, the map dims hexes outside the available choices and numbers that don’t start with your digits.

- Travel offers **Direction** (`D`), **Hex** (`H`) and **Target** (`T`) when targets are available. Choose Direction to see the eight headings. `S1NTDNW3` travels northwest three hexes. Typing H keeps the map’s hex numbers visible. Hex requires a destination number, as in `S1 Navigation Travel Hex 42`.
- `S1NTE3` travels three hexes east. Use E, NE, NW, W, SW, SE, N or S. Distance defaults to one. `S1NTNE3, W 2` plots two legs.
- A valid heading previews as **Travel › Direction › East**, for example. For a ship in a group, you must choose **A**fter group orders, **N**ow, then rejoin or **L**eave group. Enter waits for this choice and Escape goes back. An urgent order (`!`) already specifies immediate execution. `S1NTDEN` and `S1 Navigation Travel Direction East Now, then rejoin` are equivalent. Use a space to separate a partial heading from a policy if they overlap. Escape removes the policy first.
- `S1NTT` lists other ships, contacts and asteroids. `S1NTTS3` travels to S3’s current position. Inside Target, S means ship. Directly after Travel, `S1NTS3` still means south three.
- `S1NTH42` and `S1NT42` select H42. `S1NTShip3`, `G1NTC3` and `S1NTO2` remember the current location. If still occupied by the target, stop adjacent. If it moved, choose a response to the alert.
- `S1NFS3` tracks S3. Follow accepts ships, contacts and asteroids. `G1NPH12H34` patrols between waypoints, retracing the actual route. One waypoint returns to the activation hex.
- Use arrows or the keypad after a ship, Navigation or Travel. In Travel › Direction, arrows also plot group routes and extend typed or Tab-selected headings. Backspace or the opposite direction retraces a plotted step. Routes begin at the projected endpoint. Use `!S1NT` to replace from the current position. With `S1NP`, Space pins a waypoint. Enter submits. Escape backs out of the plotted route. With just a selector such as `S1` or `Group 1` in the input, Up and Down cycle through commands addressed only to that ID. A target ID, a longer ID such as S10, or a batch involving another recipient does not count. Use Navigation or Travel for vertical plotting. Outside plotting, an empty input recalls the full private history.
- `S1NS` stops navigation and holds remaining orders. `S1NR` resumes. `G1NRc` recalculates without clearing orders.

### Lasers and the weapon queue

Ships start with full lasers. Default capacities are Scout 10, Fighter 15, Frigate 25 and Destroyer 40. Order one shot with `S1WFC3`. Refill is automatic and never fires another shot. For the live store, target and pending shots use `S1WQ`. For component integrity, rates, hull, shield and shortages use `S1S`.

**Charge** sets a persistent refill level when the order reaches the front. `S1WC10` and `G1WC50%` maintain 10 and half of each ship’s capacity respectively. Percentages use laser capacity, rounded down. `S1WCMax` restores the ship’s full capacity. The optional words **to**, **Power** and **P** are accepted. Lowering the level immediately returns excess to the battery up to capacity. The preview shows any energy that must be vented. The reactor runs while flying, aiming and firing. A step takes priority, then ready laser and shield transfers share scarce energy. Pause freezes all progress.

**Focus** applies to one shot at a ship or contact. Press Enter without a suffix for General. Append **F** and **E**ngines, **W**eapons, **S**hield generator or **R**eactor to trade penetrating hull damage for system damage. `S1WFC3FE`, `s1 wea fir c3 foc eng` and `S1 Weapons Fire C3 Focus Engines` are equivalent. Try `S1WF10TC3FS` or `G1WFC3P50%FW`. In a direct channel omit the recipient. After a target, F opens Focus. In the power position F means Full. Directions and hexes cannot take Focus. A blocker takes a general hit. [Damage examples](game-mechanics-plan.md#7-laser-combat-in-the-continuous-sandbox) explain the trade.

**Follow and Fire** combines a persistent Follow with one independent shot. Use `S1FFC3`, `G1FFC3FR` or `Follow and Fire C3 Focus Reactor` in a direct channel for the last example. A root prefix such as `S1FolC3` also orders a shot. Use `S1NFC3` to follow only. Inspect or change the two queues separately. Ships keep their prepared amount while waiting for range or clearance. Each group member tracks and fires independently.

The assistant shows current stored charge while aiming. For multiple ships it sums potential damage after rounding each shot down. Queued shots use projected charge once aimed. The tactical officer reports remaining charge after firing.

For `S1WF`, choose **Full** (`F`, `Fu`, `Ful`, `Full`), **50%** or **10**. Full fires all stored charge. A percentage uses that share of the store rounded down, and a number spends exactly that many points. Each shooter must have enough charge to fire at least one point and cover the requested amount. Unused charge stays stored. Maximum is available only for Charge. The word **Power** is optional. The older `St` shortcut still means Full. After aiming, press **Enter** to fire.

**Target** tracks a moving ship at any bearing. The dashed circle shows targeting range. Solid mint rings mark clear enemies and asteroids. Dashed amber rings mark obstructions. The red line shows predicted first contact. Use `S1S` to check range, speed and turn rate.

`S1WF10T` lists targets clear for at least one shooter. Enter a known ID directly to wait for an opening. For example, `S1WF10TC3` and `S1 Weapons Fire Power 10 Target C3` are equivalent. In a direct channel, use `WF10TC3`. A friendly ID deliberately targets that ship. A different ship or asteroid in front blocks the order. The order reacquires automatically on return to range. Losing the target entirely before commitment cancels the shot.

For a personal shot, **Wait** keeps the current course, **Follow** adds pursuit when offered and **Cancel** removes the shot without spending it. Group members wait independently without repeated alerts. Check `G1WQ` for their individual states.

`S1WF50%H` highlights fixed centers within range and visible to every shooter, including occupied destinations. Aim with the arrow keys, numeric keypad, a click or a number. For example, `S1WF50%H42` fires at a fixed position. Escape backs out of the target before the power setting.

Target-first shortcuts use the same rules. `S1WFC3` fires Full and `S1WFC3P10` spends 10 stored energy. Use `S1WCMax,S1WFC3P50%` to track C3 while charging from empty. An active Charge looks ahead only to the next Fire order and completes before firing. Power is evaluated when the shot becomes active. During automatic refill, Full uses what is already stored. Fire keeps the configured refill level. Aim at S3, C3, O2, a hex or one of E, NE, NW, W, SW and SE. Direction shots have no acquisition limit. Both direction and hex shots wait when a friendly is first on the ray, even beyond an empty aim point.

**Commitment** starts when the nose is aligned, the shot is ready and the path is clear. A flash marks the locked bearing. During the short launch delay, you can still navigate and edit later orders. You cannot cancel, replace or discharge the committed shot. The laser leaves the moving ship along that bearing and hits the first body or travels to the board edge. A late crossing can cause friendly fire. Refill never repeats an order.

`S1WD` offers All, 50% and 10. Press Enter on `S1WD` or use `S1WDA` for All. `S1WD50%` returns half the stored energy, rounded down. `S1WD10` returns exactly 10. Percentages from 1% to 100% and positive whole amounts must return at least one point and cannot exceed the store. Any discharge disables automatic charging immediately, cancels the active weapon order and holds remaining weapon orders. Each ship keeps its unused charge.

### Queue controls

Press **Shift+Enter** to append an order. The reply gives its position and lists the queue in order. For example, with three navigation orders on S1, typing `S1NTH42` and pressing Shift+Enter adds **NQ4**. An empty navigation or weapon queue starts on hold. Start it with **Enter** on `S1NQ1E` or `S1WQ1E` (replace S1 with G1 for a group). Navigation also accepts `S1NR` to resume. Active queues continue in sequence. A held group navigation queue leaves personal orders running until released. For a ship in a group, Shift+Enter chooses **After group orders** when a travel policy is still required. Explicit priorities such as `!` and **Now, then rejoin** take precedence. Ordinary Enter still appends nonurgent orders and follows the Preserve last command setting.

| Action | Navigation | Weapons |
| --- | --- | --- |
| Inspect | S1NQ | G1WQ |
| Select position | S1NQ2 | G1WQ2 |
| Execute | S1NQ2E | G1WQ2E |
| Delete | S1NQ2D | G1WQ2D |
| Next | S1NQN | G1WQN |
| Top | S1NQ3T | — |
| Bottom | G1NQ1B | — |
| Swap | S1NQ3S2 | — |

NQ1 and WQ1 identify the first orders. Type `S1NQ` or `G1NQ` to see the full list in Command Details. Enter sends it to chat. Add a number to see one order and the available actions. A ship’s eligible navigation order can still be started with just its number. During group duty, the ship’s NQ edits its suspended individual orders. Use the group’s NQ to edit group orders.

- **Top** cancels the first order and moves the selected order to NQ1. For example, `S1NQ3T` leaves the old NQ2 in second place.
- **Bottom** moves the selected order to the end. Moving NQ1 lets the next order take its place.
- **Swap** exchanges two orders. Type `S1NQ3S` to see every other valid position. Add the number, for example `S1NQ3S2`. Missing, identical and out-of-range positions leave the queue unchanged.

Positions update immediately, even when a ship must finish a step already underway. Tab offers only actions that change the selected position. Shortcuts and unambiguous prefixes work without Tab. For example, `S1NQ3S2`, `s1 nav que 3 sw 2` and `S1 Navigation Queue 3 Swap 2` are equivalent. In S1’s direct channel use `NQ3S2`. Top, Bottom and Swap apply to navigation only and cannot be combined with `!`.

Deleting a future shot leaves current charge intact. Deleting an unfinished Charge stops automatic transfers and leaves the partial store available. Use one `!` before the selector, immediately after it or at the end of the order. For example, `!S1NTDE3`, `S1!NTDE3` and `S1NTDE3!` all replace the navigation queue with three steps east. In a direct channel, use `!NTDE3`. A committed step finishes first.

Before commitment, an urgent weapon order replaces the weapon queue independently of navigation. `S1WDAll!` clears pending weapon orders and discharges the laser. Urgent queue execution keeps the selected order and discards the others. Using `!` with Inspect or Delete clears the whole indicated queue. An urgent alert reply such as `!A1 Cancel order` discards later orders before resolving the alert. `G1NS!` stops and clears group navigation. Urgent Resume or Recalculate keeps the current order and clears later orders. For immediate commands such as `!S1 Status`, `!S1C` or `!G1MN Blue`, the recipient cancels orders before carrying out the command. Put the marker first when entering a name so a final exclamation mark can remain part of the name. Invalid drafts leave queues intact.

`S1!` cancels all ship orders, discharges the store and disables automatic charging. `G1!` cancels group orders and releases personal queues.

### Management and group priority

- Previews separate selected ships or groups with commas. Use `S1S2MAG1` to add ungrouped ships to an existing group. If any ship belongs to a group, use `S1S2MTG2` to transfer the whole selection. Transfer creates the destination if it does not exist. Command Details tells you before submission. Single ships use the same A and T shortcuts.
- The Navigation menu shows group IDs for selected ships. Use `S1S2ML` or `S1 S2 Management Leave group` to leave all groups. Ships without memberships are unaffected. This option appears when at least one selected ship belongs to a group.
- `S1S2MCG3` creates a group. Type an unused ID or press Enter or use Tab then Space to select the first free one. Press Enter again to create the group. Transfer and Create remove previous memberships immediately on submission, without confirmation. Empty groups keep their IDs.
- For multiple groups, `G1G2MTG3` transfers live members and `G1G2MCreG4` creates a new group. Bare `MC` and `MCr` retain their Combine meanings here. Use `MCre` to see the suggested ID.
- Use `G1MAS1S2`, `S1S2G1MA` or `G1MAA` (all live ships). Append `Name Blue Wing` during creation or send `G1MN Blue Wing`. Groups may overlap. `G1MRS2` removes S2. `S1ML` leaves all groups.
- `G1MCG2` or `G1G2MC` combines into G1. Append R to retain orders (default) or C to clear. `G1MD` disbands G1.
- `S1S2NTE3` and `G1G2NTE3` address each ship once. For a mixed selection, the choice applies only to ships in groups. For a personal route like `S1NTH50`, choose A for After group orders, N for Now, then rejoin or L for Leave group.
- `S1MN Red Falcon` sets a name of 1–20 characters. Use `SFalconNTW` or `GWingNQ` with a unique fragment of four or more characters. Three letters suggest IDs for Tab. Exact names take priority. If text after G is unrecognized, the assistant explains how to find a group with G List or start your first group.

## Alert replies

Active alerts keep their routes and firing targets on the map even when the command field is empty. Active alerts use yellow text and highlight the alert ID. Command Details identifies who needs a reply. Group commanders send alerts for group orders. Each alert lists the affected ships. Ships that need the same decision share one alert, even if they stop at different times. Different choices get separate alerts. A group member executing a personal order still sends its own alert.

Use `A1`, `G1A1` or `G Blue Wing A1` to inspect a group alert. Append the reply as usual, for example `G1A1W`. The group must own the alert. Use `G1MA` for Add. Wait, Find way, Move and Follow apply to the listed ships. Cancel order and Stop end the current group order for everyone and release the next order. The group commander also sends wait updates and clearance messages.

The alert determines the meaning of each shortcut. Select a ship or group to see active alert IDs in Command Details. Type `A1` to inspect the alert or `S5A1` to verify that a personal alert belongs to S5. Both forms accept the same replies. For example, `S5A1F` finds a way around an obstacle when A1 is S5’s blockage alert. Expired and mismatched alerts cannot be answered.

| Alert | Shortest form | Expanded meaning |
| --- | --- | --- |
| Route blocked | `A1W` | Wait for clearance indefinitely |
| Route blocked | `A1W5s` | Wait and report every 5 seconds |
| Route blocked | `A1W2m` | Wait and report every 2 minutes |
| Route blocked | `A1F` | Find way around the obstacle |
| Route blocked | `A1C` | Cancel order |
| Target moved | `A1F` | Follow the target |
| Target moved | `A1M` | Move to the target’s new position |
| Target moved or lost | `A1S` | Stop |

Ships wait automatically for movement energy and resume the same route. A disabled engine or an empty battery with a disabled reactor can block travel indefinitely. Check Status and NQ. Cancel the order, release the ship from its group or discharge stored laser energy if power is the only issue.

**Wait** keeps the original order and resumes automatically as soon as the route clears. An optional positive whole number with `s`, `sec`, `m` or `min` sets the reporting interval. For example, `A1W5sec` and `A1 Wait 5 sec` are equivalent. Reports repeat only while blocked, require no reply and pause with the simulation. Without an interval, the ship waits silently until clearance.

**Find way** also accepts `A1N` or `A1 Navigate`. **Cancel order** releases the next queued order.

For a blocked or out-of-range shot, use the offered Follow, Wait or Cancel reply.

## Ambiguities and limits

| Input | Interpretation |
| --- | --- |
| S1S, S1NS, S1NTS3 | Status, Navigation Stop, Travel south three |
| S1NTShip3, S1NFS3, S1WFS3 | Travel to the current location, follow or fire at S3 |
| G1NR, G1NRc, G1MR | Resume, recalculate route, remove members. R never falls back to recalculation. |
| S1MN3, S1MNE3 | Ambiguous old movement. Use S1MN 3 or S1MName3 for a numeric name. Compact alphabetic names still work. |
| G1WD, G1MD | Discharge weapons, disband group |
| A1F | Follow or Find way according to the alert |

## Shortcut compatibility checks

| 008 input | 009 replacement |
| --- | --- |
| S1NE3, S1NS3, S1MN3 | S1NTNE3, S1NTS3, S1NTN3 |
| S1MS3, S1FS3, S1PH12 | S1NTShip3, S1NFS3, S1NPH12 |
| S1FiC3P10, G1Di | S1WFC3P10, G1WD |
| S1Q2D, S1QW | S1NQ2D, S1WQ |
| G1AS1, G1D, S1N Red | G1MAS1, G1MD, S1MN Red |

Rules version 11 preserves compatible orders and never accepts a legacy lethal approval. See [save compatibility](../README.md#save-and-load). Historical commands remain editable on recall.
