# For Human Usage - AI agents do not touch this file
ANDRÁS DO NOT BASSZ EL MORE TOKEN for UI amíg a gameplay FOS!

fix(UI): review the available player color options and replace them to have a set of 10 discting color in respect to each other. Find a colorset that dont have similar colors
fix: in chat header, have the player type icon the same color as the player
fix(UI): the seed has a second row, it should be fit into one row, you can change font size to fit, seed number will be most likely copied anyways
fix(ui): remove "laser starts ful" label, move asteroids and clustering in one row and below the ship composition as it is not as important.

feat(sound): add ship explosion sounds
feat(ui): explosion effects, ship damage and degradation on ship icon and even background marker, and destroyed ship persistent derbis

feat(music): rewrite music during simulation to be a much more faster, energetic it should also basic context awarenes, when there are lot of fireing and destroying then make it faster, more dynamic, when game is relaxed, the music should follow

feat(setup): let player add different ship types
feat(CP): direct comm channel display  profiles of involved (when there is enoguh space)
fix(CP): alias should work for groups as well if valid, like nth or wfft . those two should be default aliases for groups as well, as multiselct groups and ships
feat(group): if there are no existing groups do not display Add to group option
fix(alert): alert first options not selected by enter. Also on alert list, first alert should be selectable. user should quickly walk through alerts
feat(fire): continous fire option. fire once, - Single shot / repeated
fix(UI): when simulation is resumed, do not keep messenger messages appearing. also make sure messenger responses simulated delay time is in sync with game speed so that no messaqes queueu up

# Later
eat: on hold orders. issue the command, but wait for execution. have a global execute all for entire fleet, or targeted by group or ship
feat: Id contacts by: Contact: neutral, intent is not known, Enemy, Friendl, Ally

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
- move commands DONE
- players - 007 DONE
- firing - 008 DONE 
- command hierarchy - 009 DONE
- ship components - 010 DONE
- game setup - 011 DONE
- AI players (prompt milestone)
- shields (prompt milestone)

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