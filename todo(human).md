# For Human Usage - AI agents do not touch this file

- ui: when ships are linked, display it with a common border, and change ship icon to represent this link, so they visually distinguishable
- when creating numbered prompts, separate game rule/ui implementation from balance and ai finetuning. Keep the requirement within the same prompt, but first implement the game rule / ui changes and set AI stragegy that is required to work and then stop when a manually testable build is done. The tests should cover functions, not balance. So i can test them manually. Once it is approved then start adjusting and finetuning ai strategies. 




- gameplay: major update. start with one ship. Explore starfield, Encounter enemies and later other objects. Kind of an FTL rouge like, how long you can survive.
- gameplay: the battle is just one part of the game, but also can be run as standalone simulations