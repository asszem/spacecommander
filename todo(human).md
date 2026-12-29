# For Human Usage - AI agents do not touch this file
feat!: players
any number of players with any number of ship
A player can issue orders only to the object he owns (ships, groups, later other objects)
player names have different colors
Ids of ships, groups, objects belonging to the player should always be displayd in the players color as well as the players name.
The crew channel should display the player name. only messages for that player is visible
Add a players button to the top menu, it should pause the game, and display available players. user can add, edit and remove players and their names and colors. when player is removed, remove all their ship. when new player is added, right click should have an option to add ship to that player.
The crew channel player name should be a clickable list to change players
Currently all players are human controlled
Players state should also be preserved

# commands to be implemented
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
capture - target - use crew, xp, fight, prerequisites: enemy ship engine is disabled, locked next to it

# roadmap
- feature complete move commands
- add players (prompt milestone)
- add AI player for move commands (prompt milestone)
- add ship components (prompt milestone)
- add fireing (prompt milestone) 
- add shields (prompt milestone)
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