# For Human Usage - AI agents do not touch this file

fix!: remove hex markers for non selected ship (patrol and move markers), just let the ship move
feat: let ships to be named and refrenced like groups 
feat: when order execution is blocked, wait a few ticks before reporting an alert and if the obstacle disappeared, resume execution
feat: when an order is blocked for a longer time, send reminder alert

feat: add queue numbers so they can be referensed s2q3e = ship 3 queue 3 execute or s2qn = ship2 queue next s2q3d = ship2 queue3 delete
feat: select multiple groups execute commands for each group member. If ship is part of multiple groups, execute it once.

fix: when group move command target is selected, display marker on map of planned route 
fix: status not completing, like s2s should autocomplete to s2status. simply calling a ship also display the status
fix: distance value should be accepted witout space, like g3mn3 = group 3 move north 3 but g3m3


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

# concepts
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