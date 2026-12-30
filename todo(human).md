# For Human Usage - AI agents do not touch this file
| UI element | Name |
|---|---|
| Green expanded command text | Command Preview |
| Available command options | Suggestions |
| Information below the preview | Command Details |
| Editable text field | Command Input |
| Yellow active alert indicator | Alert Badge |


fix: multiselect mode. Command preview should have selected objects (ships or groups) separated with comma, 
s1s2mg does not trigger group mode. If only Group is available, then command details text should not mention naming. command detail currently completely wrong
fix: navigation queue when queue1 is selected, the command details should display what is it about, same with other queues
?fix: navigation, travel, hex ? but probable becasue of interrupted execution

fix!: weapon fire targeting hex only valid hex (in line of sight) should be selectable
fix: weapon fire hex is not actually firing
fix: disable ESC out from command panel accidentally. Only clicking away should move away focus
fix: when an alert is shown, always display the related map markers if there are. So when firing is blocked, display the target, etc
fix: when alert was sent because of blocking, but user did not respond, then keep trying to find way automatically and report back again if not successfull
fix: in queue order chat message should remove . dots, add a natural sounding intro, like "Aye captain, these are our orders"
fix: weapons queue preview has incorrectly duplicated Ship1 Weapons queue
fix: g2as4 not working
fix: cursor keys should not start nav target selection when ship is selected
remove: follow and fire option. We will do it when implementing AI
feat: display group id below ship id for grouped ships
feat: make ! work for every command to clear queue and immediatelly execute that command
feat: chat message use player name instead of You
feat: comm channel to multiselected ships 
feat: UI changes to space control design, better chat bubble background colors
feat: Message queuing an order should display the actual current order and the que id of new task.
Something like: "Captain we have queued this action as NQ4" and then display the actual content of the queue, the new item at the last place
feat: when nq (navigation queue) is selected, the command details should list all queueus, so dont have to ask all the time
feat!: selected queue actions - when a nq is selected (eg nq3), besides Delete command add Top, Bottom, Swap<number> commands. Top moves the top of the list, cancelling whatever the top was, bottom moves to the bottom of the list, and swap is changing with the number provided. Valid number options can be any que id except for itself. When queue order is changed, renumber them accordingly, so if nq3 was moved to top, it becomes nq1
feat: navigation travel command preview should say "Navigation Travel to" and then the suggestions
feat: when a ship or group selector is typed, the up and down arrow only displays history for that specific object
feat: when multiple ship weapon recharge is selected, if the target amount exceeds capacity for any of the ships, recharge those ships only until 10 energy remains, so this should not block the execution of order, just these ships will not recharged the amount
feat: fire select hex use the cursors as well. only valid hex to be selected
feat: when contact is selected, display its current energy level

# bottom bar 
feat: bottom bar only show data for actually selected ship or group. 
Values should be highlighted (numbers, IDs)
Do not use . as a separator. 
Ship
Ship Name - Ship activity - Energy level - Energy Status - Laser Charge value - Laser Status - Active Nav Queue - Active Weapon Queue
Ship1 - Idle - 371E - Discharging - 234 - Charging - Follow S2 - none
Ship2 - Travelling - 371E - Discharging - 234 - Idle - Follow S2 - none

Multiselect Ships
Ships - Total Energy - Total Laser Charge


Group
Group Name - Group activity - Active Nav Q - Active Weapon Q - Ships in group
G1 - Travelling - Following C2 - Charging - S1, S3, S4


# commands to be implemented
shield - target - up|down|energy? 'minden energiát az elülső elhárító pajzsokra'
formation - for groups or selected ships to assume a formation
look? - move cursor over map to select ships and display their info
alert - red alert, yellow alert - change chat color, execute alert specific commands (like shields up, weapons charged, etc)
scan - use energy to retrieve information about enemy ships or objects
comm - target - message = cs1 = filter comm channel message to selected ship
comm - close - close open comm channel (remove filter)
comm channel between friendly ships - filter chat for messages from that ship only 
repair - id - component
comm channel between enemy ships - Later
protect - target - when target is being attacked by another ship, attack that ship
capture - target - use crew, xp, fight, prerequisites: enemy ship engine is disabled, locked next to it

# roadmap
## Base features
- feature complete move commands DONE
- add players - 007 DONE
- add firing - 008 DONE (but needs to be tested)
- add shields (prompt milestone)
- add ship components (prompt milestone)
- add AI players (prompt milestone)

## Additional features
- add repair (prompt milestone)
- add scan (prompt milestone)
- add interplayer communication (cease fire, threaten, alliance, declare war, no firing, transfer ship)
- add alerts and fleet wide commands (prompt milestone)
- add formations (prompt milestone)
- reserve domain and deploy to mediacenter (prompt milestone)
- user account to save progress (prompt milestone)
- add mobile interface
- use indexedDB instead of localstorage if needed
- Presaved scenarios
- Win conditions, victory dance
- Capture minigame
- Customizable hex grid size
- Different ship types and sizes


# concepts
## AI chat
Switch chat between players. If AI player is playing, disable the input field, but let see the commands AI put there and see all messages. So the spectator will see how and what decisions that AI made

## Shields
Shield draw energy. Shield can immediately raised and disabled. Energy level of shield should have a default and command can differ
Maximum shield. 
When shield is hit, it will absorbe the energy
Shield mechanic 
Maybe a shield have a maximum energy cap, like 200. The shield needs to be charged.
Charging should be slow so during combat ships are not charging their shield. or yes?
shields depleted should recharged, but slower. 

Shield needs to be penetrated. if the ship does not have more energy the shield should not be recharged.
At this point maybe worth separating energy from hull. 
Hull 100hp
Energy 100w
Energy recharges, hull repairs
Energy needs for movement, shield and laser
Hull is attacked by laser and if destroyed then ship is blown
If shield is depleted becaue no more energy, then.

Energy system. Now this is an interesting layer. Components would need energy to operate.
Maybe component system and shields needs to be developed together?
Shield is a component.
Weapon system is a component.





## Ship Components Health and targeted damage and repair.
Introduce Ship Components. Each ship has different components
A component operational status
Hull 
Shield Generator
Engine 
Reactor 
Radar 
Comms 
Weapons
Life support
Holodeck

## Communication
With own ship: status and commands can be assigned only between ships with working radio. If radio is broken, ship will ignore every command. XO should alert user. Ship radio can be repaired if friendly ship connects to it and selects repair action.

## XP
Ship commander and ship crew. Impacts initiative, reaction time, etc

## Ship crew
Captaion of ship - the AI with its own decisions and style, can be named
Crew of ship - like engineer for repairs, tactical for fire, navigator for movement - boost ship stats
Crew and captain can transfer

## FTL gameplay
gameplay: major update. start with one ship. Explore starfield, Encounter enemies and later other objects. Kind of an FTL rouge like, how long you can survive.
gameplay: the battle is just one part of the game, but also can be run as standalone simulations

## General gameplay
Player can be named


| UI element | Name |
|---|---|
| Green expanded command text | Command Preview |
| Available command options | Suggestions |
| Information below the preview | Command Details |
| Editable text field | Command Input |
| Yellow active alert indicator | Alert Badge |

Collectively, we can call this area the Command Panel