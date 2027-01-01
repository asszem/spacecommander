# For Human Usage - AI agents do not touch this file
ANDRÁS DO NOT BASSZ EL MORE TOKEN for UI amíg a gameplay FOS!

vim commands: :source - restart scenario

feat: insert/visual mode
in insert mode, user can type in commands the usual way. ESC or jk exits insert mode
visual mode: display a subtle crosshair on map, hjkl moves it, s, c, o, and object names still identiy ship, once ship is locked and enter is pressed, or i, enter insert mode
the input field placeholder should say insert mode or visual mode
Add option to game menu to Enable Insert Mode on/off. Default on. If it is off, disable this feature and make input work as before

feat: new colon command :q! to quit game without saving. :q would complain that game is not saved. :w open save dialog, :e open open.  cpa should inform accordingly  when :q! executed start a new game. This is a vim inside joke
feat(ui): Keep the cool hex animation mouse hover effect during paused state.
feat(ui): remvoe the cirle around asteroids.

| Phase | Deliverable | Relative effort |
|---|---|---|
| 1 | Shared geometric calculations and tests | Medium |
| 2 | Continuous tracking, firing and collision | High |
| 3 | Ship characteristics and balance configuration | Medium |
| 4 | Rendering, overlays and keyboard commands | Medium |
| 5 | AI compatibility and regression testing | Medium |
| 6 | Balance experiments | Medium |
| 7 | Intelligent tactical AI | High |

# ----- After AI improvements ----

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
comm channel between enemy ships - Later
repair - id - component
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
- AI players - 012 DONE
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