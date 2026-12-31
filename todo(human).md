# For Human Usage - AI agents do not touch this file
ANDRÁS DO NOT BASSZ EL MORE TOKEN for UI amíg a gameplay FOS!


Alert
fix: when alert was sent because of blocking, but user did not respond, then keep trying to find way automatically and report back again if not successfull


# bottom bar 
feat: bottom bar only show data for actually selected ship or group, or multiselected ships or groups
Visually redesign bottom bar to be consistent in presentation.
Values should be highlighted (numbers, IDs)
Do not use middle dot . as a separator.
Displayed info should be consistent. Bottom bar can never grow vertically or wrap. 
The intent for it is to get a quick overview of most important information of selected entities.
Detailed information is provided by status command. the bottom bar displays information immediately
You may change font size, layout, add separators, its up to you
Design it and implement it. 

Ship
Ship Name - Ship activity - Energy level - Energy Status - Laser Charge value - Laser Status - Active Nav Queue - Active Weapon Queue
Ship1 - Idle - 371E - Discharging - 234 - Charging - Follow S2 - none
Ship2 - Travelling - 371E - Discharging - 234 - Idle - Follow S2 - none
Multiselect Ships
Ships - Total Energy - Total Laser Charge
Group
Group Name - Group activity - Active Nav Q - Active Weapon Q - Ships in group
G1 - Travelling - Following C2 - Charging - S1, S3, S4

# Later
feat: on hold orders. issue the command, but wait for execution. have a global execute all for entire fleet, or targeted by group or ship
feat: Id contacts by: Contact: neutral, intent is not known, Enemy, Friendl, Ally
fun: use different guinea pigs for different players. changing a pig should rotate the pig assigned for player
feat(ui): command detail text can be smaller

## commands to be implemented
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
- add firing - 008 DONE - Testing, Fixing. BALANCE 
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
- Zoom 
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