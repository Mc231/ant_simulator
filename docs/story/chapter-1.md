# Chapter 1: "The Hungry Queen" — characters and lines

Rules: [../specs/chapter-1.md](../specs/chapter-1.md). This file is the source of every spoken line; the ids are used in code and tests.
A line has at most 90 characters. Speech is simple English. Nobody explains keys; the prompts do that.

## The story

Winter took most of the colony. A young nest is left: one weak queen, a dozen workers, almost no food. You are one of the
workers. You have no name, because you may die, and then your next sister goes on. The colony is the hero, and it remembers.

Something large hunts near the seeds. The old scout has seen its shadow and nobody believes it.

## Characters

| | **Orsa**, the queen | **Tilly**, the nurse | **Old Bark**, the scout | **Nettle**, the fighter | **Longshadow**, the spider |
|---|---|---|---|---|---|
| Place | Queen's room Q | Nursery N | On the mound, beside the entrance | Lost near the big stone; later beside you | Its hollow beyond the seeds |
| Looks | Three times your size, dark, slow | Small, pale, always busy with an egg | Grey with dust, one antenna short, a scar on the back | Red, broad head, thick jaws | Grey-brown, eight eyes, legs as long as five ants |
| Wants | Daughters who live to see summer | More room, more quiet | To be believed once more | To fight, and not to say thank you | To eat |
| Fears | That this is her last brood | Damp, mould, being too late | The seeds after dusk | Being carried | Many ants at once |
| Speech | Calm, short, warm. Calls you "daughter" | Fast, practical, counts everything | Dry, slow, half a joke | Blunt. Two or three words | None. It drums on the ground |
| Gives | Main quests | Digging, news of the young | Side quests, the boss | Her jaws | The end of the chapter |
| Changes | Weak at first, fills the room with eggs at the end | Begins to trust that you come back | From mocked to heard | From alone to yours | From rumour to meat |

**You:** never speak. When you die, whoever spoke last to you greets the next ant with a line of its own (`again`).

## Main quests

### M1 "A Hungry Queen"
| Id | Who | Line |
|---|---|---|
| m1.start.1 | Orsa | You are awake, daughter. Good. So few of us are. |
| m1.start.2 | Orsa | I cannot lay on an empty stomach. The store is nearly bare. |
| m1.start.3 | Orsa | Bring five pieces of food down to it. Anything the forest gives. |
| m1.wait | Orsa | The store first, daughter. I will wait. I am good at waiting. |
| m1.done.1 | Orsa | I can smell it from here. Fruit, and rain on it. |
| m1.done.2 | Orsa | Look. The first eggs of the year. Tell Tilly to make room. |

### M2 "Room to Grow"
| Id | Who | Line |
|---|---|---|
| m2.start.1 | Tilly | Eggs? Now? I have four places. Four! And she is only starting. |
| m2.start.2 | Tilly | There is a hole behind the guard room. Somebody began it and gave up. |
| m2.start.3 | Tilly | Dig it out and carry the soil outside. Outside, please, not my floor. |
| m2.start.4 | Tilly | Call the others with you. Twelve loads alone is a long day. |
| m2.wait | Tilly | Still soil in it. I looked. Twice. |
| m2.done.1 | Tilly | Dry. Round. Quiet. Oh, this is a good room. |
| m2.done.2 | Tilly | Ten places now. Go, go, I have to carry them over. |

### M3 "Meat for the Young"
| Id | Who | Line |
|---|---|---|
| m3.start.1 | Tilly | They hatch, and all they do is open their mouths. |
| m3.start.2 | Tilly | Fruit keeps you running. It does not make an ant. Meat does. |
| m3.start.3 | Tilly | The beetle on the branch is meat. So are ticks, if you dare. |
| m3.start.4 | Tilly | Get us to twenty ants. Then I will sleep. For a moment. |
| m3.wait | Tilly | Not twenty yet. I count them every time I turn round. |
| m3.done.1 | Tilly | Twenty. Twenty! Listen to all those feet. |
| m3.done.2 | Tilly | Old Bark is asking for you. He is not smiling. He never does, but still. |

### M4 "Longshadow"
| Id | Who | Line |
|---|---|---|
| m4.start.1 | Old Bark | Six of us went to the seeds last autumn. I came back. |
| m4.start.2 | Old Bark | It does not chase. It waits, and then it is on top of you. |
| m4.start.3 | Old Bark | One ant is a meal. Twelve that hold its legs are something else. |
| m4.start.4 | Old Bark | Hold the legs, bite the belly. When it lifts its front, run. |
| m4.start.5 | Old Bark | Say the word and we march. I am coming too. I have a leg to collect. |
| m4.few | Old Bark | Too few of us. I will not count that many bodies again. |
| m4.wait | Old Bark | It is still there. I can feel it drumming. |
| m4.lost | Old Bark | It eats and it sleeps. Breathe. Raise more. We go again. |
| m4.done.1 | Old Bark | So that is how big it was. I had begun to think I made it up. |
| m4.done.2 | Orsa | You brought them home, daughter. Most of them. I will remember the rest. |
| m4.done.3 | Orsa | The path past the seeds is open. Rest now. Then tell me what is out there. |

## Side quests

### S1 "Nettle Is Missing"
| Id | Who | Line |
|---|---|---|
| s1.start.1 | Old Bark | Nettle went out alone. Of course she did. |
| s1.start.2 | Old Bark | I lost her smell by the big stone, on the side of the morning sun. |
| s1.start.3 | Old Bark | If she says she is fine, she is not. |
| s1.wait | Old Bark | The big stone. Look low. |
| s1.found.1 | Nettle | Tick. Behind you. |
| s1.free.1 | Nettle | I had it. |
| s1.free.2 | Nettle | ...Leg is stuck. Walk slowly. I follow. |
| s1.done.1 | Old Bark | Both of you, and only one limping. That is a good day. |
| s1.done.2 | Nettle | You go out again? Then I go out again. |

### S2 "The High View"
| Id | Who | Line |
|---|---|---|
| s2.start.1 | Old Bark | You know how I drew the map in my head? From above. |
| s2.start.2 | Old Bark | Climb three tall blades to the top. I will tell you which. |
| s2.start.3 | Old Bark | Mind what else likes to sit up there. |
| s2.top | Old Bark (in your memory) | That is one more corner of the world. |
| s2.wait | Old Bark | The view is better at the top. That is what tops are for. |
| s2.done.1 | Old Bark | Now you see it as I do. Do not let it make you slow. |

## After a death, and small talk
| Id | Who | Line |
|---|---|---|
| orsa.again | Orsa | Another of my daughters. Your sister was carrying something. Finish it. |
| tilly.again | Tilly | You are new. No, you smell the same. Same work, then. |
| bark.again | Old Bark | You look like the last one. Try to look like that for longer. |
| nettle.again | Nettle | New legs. Good. Come. |
| orsa.idle | Orsa | Go gently on the stairs, daughter. There are no stairs. That is the joke. |
| tilly.idle | Tilly | Shh. That one just fell asleep. I think. It has no eyelids. |
| bark.idle | Old Bark | Rain in two days. My missing antenna says so. |
| nettle.idle | Nettle | What? |
| nettle.down | Nettle | Home. I walk. Alone. |
