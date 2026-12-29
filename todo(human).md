# For Human Usage - AI agents do not touch this file

feat: display move direction in patrol with arrows in path marker
fix: recalculate route should keep the original waypoints and align the ships that they can follow that path. Do not include in route the temporary navigation detours.

fix: consistent suggestions
not good: s1 all directions there. the suggestions should work like command and subcommand and subcommand
so move directions suggested only when move is 

feat: add ! after ship or group to cancel all orders. 
feat: select multiple groups execute commands for each group member. If ship is part of multiple groups, execute it once.
feat: let ships to be named and refrenced like groups 


# commands to implement
group - id1id2id3 - merge|move|follow|attack
clear - clear all the queue for a ship or group. s2c = Ship2 clear all. s2c2 - Ship 2 Clear Queue 2
formation - for groups or selected ships to assume a formation
look? - move cursor over map to select ships and display their info
alert - red alert, yellow alert - change chat color, execute alert specific commands (like shields up, weapons charged, etc)
scan - use energy to retrieve information about enemy ships or objects
fire - target - weapon - (component) s3fs2lengine = Ship3 Fire at Ship2 with Laser Targeting Engine
player - id - name  = player 1 András = name player 1
comm - target - message = cs1 = filter comm channel message to selected ship
comm - close - close open comm channel (remove filter)
comm channel between friendly ships - filter chat for messages from that ship only 
repair - id - component
comm channel between enemy ships - Later
shield - target - up|down|energy? 'minden energiát az elülső elhárító pajzsokra'
protect - target - when target is being attacked by another ship, attack that ship

# roadmap
- feature complete move commands
- add players (prompt milestone)
- add AI player for move commands (prompt milestone)
- add ship components (prompt milestone)
- add fireing (prompt milestone) 
- add shields (prompt milestone)
- add repair (prompt milestone)
- add scan (prompt milestone)
- add interplayer communication (cease fire, threaten, alliance, declare war, no firing)
- add alerts and fleet wide commands (prompt milestone)
- add formations (prompt milestone)
- reserve domain and deploy to mediacenter (prompt milestone)
- user account to save progress (prompt milestone)


# concepts
## AI chat
Switch chat between players. If AI player is playing, disable the input field, but let see the commands AI put there and see all messages. So the spectator will see how and what decisions that AI made

## Ship Components Health and targeted damage and repair.
TBD: how damage is calculated. Should energy be distributed among parts?
Shield 100% 100hp
Hull 100% 100hp
Engine 100% 50hp
Reactor 100%  50hp
Radar 100% 20hp
Comms 100% 20hp
Weapons 100% 20hp?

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