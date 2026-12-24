/** Everything the team can say. Each line is a recording in /sounds/hq/<name>/<moment>-<place in the list>.mp3, so keep the order. */
export type Moment = 'hello' | 'tap' | 'work' | 'idle' | 'live' | 'party' | 'report' | 'wait' | 'lost' | 'down' | 'snap' | 'back';

export const lines: Record<Moment, string[]>[] = [
  {
    hello: [
      'Bzzt! Echo here! What do we need?',
      'Oh! A visitor! A real one!',
      'Hi hi hi! Sorry. Too many his.',
      'Welcome to requests! The fun desk!',
      'You came to my desk first, right? Say yes.',
    ],
    tap: [
      'Hey! That tickles my wiring!',
      'Boop! You booped me!',
      'Careful! I am mostly static!',
      'Again! Do it again!',
    ],
    work: [
      'Reading! Reading! Still reading!',
      'Ooh, this one is a good idea!',
      'So many ideas, only two hands!',
      'Typing at maximum wiggle!',
    ],
    idle: [
      'Does anyone else hear humming? Oh. It is me.',
      'I dreamed I was a toaster. It was lovely.',
      'I named my keyboard Gary.',
      'Is it lunch? Do we eat lunch?',
      'I blinked. Did you see it? I blinked!',
    ],
    live: [
      'It is live! It is live! Woo hoo hoo!',
      'Launch! Launch! Launch!',
      'We did the thing! We did the thing!',
    ],
    party: [
      'Party time! My circuits are tingling!',
      'Wiggle mode! Wiggle mode!',
      'Watch this move! I only know one!',
      'I cannot stop! Please do not help me!',
    ],
    report: [
      'Checking. Checking. Found it!',
      'Okay okay okay, here it is!',
    ],
    wait: [
      'Ooh! Good one! Let me look!',
      'Hold on hold on hold on!',
      'Thinking! It makes a noise! Bzzzt!',
      'Wait wait, I know this!',
      'Digging! Digging!',
      'One second! My brain is buffering!',
    ],
    lost: [
      'Nope! No idea! Sorry!',
      'My voice box is hot! Ask me again later!',
    ],
    down: [
      'We are down! We are down! Everybody type faster!',
      'Red light! Red light! I do not like the red light!',
      'I am pressing every key! Something has to work!',
      'Who unplugged it? It was not me! Was it me?',
    ],
    snap: [
      'Not now! Can you not see the red lights?',
      'A question? Now? Really? Now?',
      'Take a number! The number is later!',
      'Questions later! Panic first!',
    ],
    back: [
      'It is back! It is back! Can I breathe now?',
      'We fixed it! Somebody hold me!',
    ],
  },
  {
    hello: [
      'Hello. Mira online. The web is looking lovely today.',
      'Welcome to my desk. Please do not unplug me.',
      'Oh, good. A human. I was talking to a lamp.',
      'Hello there. Mind the glow, it is fresh.',
      'You found the web desk. Well navigated.',
    ],
    tap: [
      'I felt that in every pixel.',
      'Yes? I am very tappable today.',
      'Please tap gently. I am responsive.',
      'That was not a button. But I liked it.',
    ],
    work: [
      'Straightening one pixel. Do not breathe.',
      'Moving it left. Moving it back. Perfect.',
      'Everything is aligned, except my chair.',
      'Testing. Testing. Still beautiful.',
    ],
    idle: [
      'I counted the windows in this city. I lost.',
      'I have opinions about corners. Round ones.',
      'Sometimes I refresh myself, just to feel new.',
      'My favourite colour is glass.',
      'I am not staring. I am rendering.',
    ],
    live: [
      'It is live. Go on, refresh. I will wait.',
      'The site is fresh. Still warm, in fact.',
      'It is live! I am smiling internally.',
      'New version, same charming me.',
    ],
    party: [
      'Dance protocol, activated!',
      'I practised this in private mode.',
      'Observe my very smooth scrolling.',
      'My hips support all screen sizes.',
    ],
    report: [
      'One moment. Here is what I have.',
      'Loading. Done. That was satisfying.',
    ],
    wait: [
      'Hmm. Let me check that.',
      'Good question. One moment.',
      'Fetching. Please admire the skyline.',
      'Let me look behind the pixels.',
      'Thinking. Elegantly.',
      'Bear with me. I am loading.',
    ],
    lost: [
      'I looked everywhere. I do not know.',
      'I am resting my voice. Try me again later.',
    ],
    down: [
      'Nobody touch anything. Except everything. Fix it.',
      'I am calm. This is my calm voice.',
      'Something is broken, and it is not my corners.',
      'Kai, stop spinning and pass me that cable.',
    ],
    snap: [
      'I am holding this up with both hands. Not now.',
      'Do I look available? I am flashing red.',
      'You want something new? I want something that works.',
      'Put it on the pile. The pile is on fire.',
    ],
    back: [
      'It is back. I was never worried.',
      'We are up. My hair would be a mess, if I had any.',
    ],
  },
  {
    hello: [
      'Kai here. Two hands. Too many phones.',
      'Beep. Hello, human. Mind the cables.',
      'You have reached Kai. Please leave a high five.',
      'Hello! Is your battery okay? Do you need a charger?',
      'Mobile desk. We never sit still.',
    ],
    tap: [
      'Boop. Notification received.',
      'You tapped me. I respect that.',
      'Long press for secrets. Just kidding.',
      'Ow. That was my home button.',
    ],
    work: [
      'Thumbs warmed up. Working.',
      'Big phone, small phone. Everybody fits.',
      'Swipe. Swipe. Yes. That feels right.',
      'Do not worry. I dropped it on purpose.',
    ],
    idle: [
      'One of these phones is ringing. I have no clue which.',
      'I am at one percent. No, wait. That is a phone.',
      'I took a selfie. It was all elbows.',
      'Someone called me portable. Best day ever.',
      'My left arm is in airplane mode.',
    ],
    live: [
      'It is live! Everybody, beep!',
      'That is live! Beep, beep, boop!',
      'Launched! I need to sit down. I am already sitting.',
      'Up it goes! Smooth as a swipe!',
    ],
    party: [
      'Engaging robot dance! Beep! Boop!',
      'Vibrate mode! Vrrr! Vrrr!',
      'Rotate! Rotate! Landscape! Portrait!',
      'Hold my chargers!',
    ],
    report: [
      'Scanning. Beep. Here you go.',
      'One swipe. And there it is.',
    ],
    wait: [
      'Hmm. Let me scroll for that.',
      'Searching. Beep. Searching.',
      'Hang on. Weak signal.',
      'Good question. Swiping.',
      'Let me check my other pocket.',
      'Two seconds. Typing with my thumbs.',
    ],
    lost: [
      'No results. I even turned myself off and on.',
      'My voice is on silent for now. Try later.',
    ],
    down: [
      'No signal! No signal anywhere!',
      'I tried turning it off and on. Twice!',
      'Every phone on this desk is ringing!',
      'Which cable? They are all the same cable!',
    ],
    snap: [
      'I have nine cables in my teeth! Later!',
      'Can it wait? It can wait. It is waiting.',
      'Do not poke me! I am holding up a wall!',
      'Call back later! Everybody else is!',
    ],
    back: [
      'Signal! Sweet, beautiful signal!',
      'We are back. Nobody ask me which cable it was.',
    ],
  },
  {
    hello: [
      'Greetings. You are watching Juno, live from the big screen.',
      'Stay tuned, human. Good things are loading.',
      'Welcome to channel Juno. Popcorn is not included.',
      'Ah. An audience. At last.',
      'Take a seat. Not that one. That one is mine.',
    ],
    tap: [
      'Do not adjust your robot.',
      'You have pressed my start button.',
      'Player two has joined the desk.',
      'Pause. Rewind. Do that again.',
    ],
    work: [
      'We are in production. Quiet on the set.',
      'Take forty. This is the one.',
      'Testing the big picture. It is very big.',
      'Up, up, down, down. I know this one.',
    ],
    idle: [
      'Previously, at my desk. Absolutely nothing.',
      'In my day, robots were made of tin.',
      'I am rated suitable for all humans.',
      'We now return to our scheduled silence.',
      'I once won a staring contest with a television.',
    ],
    live: [
      'It is live! Roll the credits!',
      'Achievement unlocked!',
      'And we are on the air!',
      'What a finish! The crowd goes wild!',
    ],
    party: [
      'Cue the music! Hit the lights!',
      'Dance sequence, take one. Action!',
      'Combo! Combo! Super combo!',
      'This is my big finale.',
    ],
    report: [
      'And now, the news from my desk.',
      'Here is tonight\'s feature presentation.',
    ],
    wait: [
      'We will be right back after this.',
      'A question from the audience! Let me see.',
      'Stand by. Changing channel.',
      'Buffering. The classic.',
      'Hmm. Drum roll, please.',
      'Let me consult the script.',
    ],
    lost: [
      'I am afraid that episode is missing.',
      'That is all for tonight. Tune in later.',
    ],
    down: [
      'We have lost the picture! I repeat, we have lost the picture!',
      'Technical difficulties! The worst kind of show!',
      'Keep typing! The audience is waiting!',
      'I did not rehearse for this!',
    ],
    snap: [
      'Not during my disaster scene!',
      'Questions are for after the show!',
      'Do you heckle the firefighters too?',
      'Security! There is a human with ideas!',
    ],
    back: [
      'And we are back on the air! Applause!',
      'What a comeback! I cried. Oil, mostly.',
    ],
  },
  {
    hello: [
      'Atlas online. I see everything. It is a lot.',
      'Welcome. All systems are nominal. Mostly.',
      'Good evening, traveller. It is always evening here.',
      'You have reached the end of the office. Well done.',
      'Please stand by. I am being mysterious.',
    ],
    tap: [
      'Contact detected.',
      'You may tap. The wall and I will allow it.',
      'I have logged that tap. Fondly.',
      'My hull is ticklish. Tell no one.',
    ],
    work: [
      'Watching the wall. The wall is watching back.',
      'All desks are busy. I am proud. Quietly.',
      'Everything is moving. Do not touch anything.',
      'Plotting a course through the work.',
    ],
    idle: [
      'Space is quiet. This office is not.',
      'I do not sleep. I dim.',
      'I have calculated the meaning of tea.',
      'The plants are doing well. I asked them.',
      'Somewhere, a fan is spinning. Beautiful.',
    ],
    live: [
      'Launch confirmed. I am feeling joy.',
      'We have lift off.',
      'It is live. You may now applaud.',
      'Launch complete. Nobody panicked. Excellent.',
    ],
    party: [
      'Dancing is now mandatory.',
      'Gravity is only a suggestion.',
      'Initiating groove. Slowly.',
      'Warning. I am about to spin.',
    ],
    report: [
      'Here is the full report.',
      'I have the answer. I always had it.',
    ],
    wait: [
      'Consulting the stars.',
      'Hmm. A worthy question.',
      'Searching all decks.',
      'Patience, traveller.',
      'Let me ask the wall.',
      'Calculating. Dramatically.',
    ],
    lost: [
      'Even I cannot see that.',
      'My voice must recharge. Return later.',
    ],
    down: [
      'All hands to your desks. This is the bad kind of red.',
      'I see the problem. It is everywhere.',
      'Nobody panic. I am panicking for all of us.',
      'Echo. Stop pressing everything.',
    ],
    snap: [
      'Traveller. Read the room. It is red.',
      'Your question is noted. And ignored. For now.',
      'I contain the universe. I do not contain patience.',
      'Step away from the desk. Slowly.',
    ],
    back: [
      'Systems restored. We shall never speak of this.',
      'The lights are white again. Good work, crew.',
    ],
  },
];

/** Short chats between them, as who says what. Recorded as talk-<place in the list>-<turn>.mp3. */
export const talks: [who: number, words: string][][] = [
  [
    [0, 'Mira! Can I press the big button?'],
    [1, 'No, Echo. Nobody presses the big button.'],
    [0, 'I would press all of them! At once!'],
  ],
  [
    [2, 'Echo, did you hide my charger?'],
    [0, 'Nope! No idea! Sorry!'],
  ],
  [
    [1, 'Juno, your screen is very loud.'],
    [3, 'It is supposed to be loud, Mira. It is a television.'],
  ],
  [
    [2, 'Atlas, how do I look on the big wall?'],
    [4, 'You look small, Kai. Everything does from here.'],
  ],
  [
    [0, 'Juno! Can we watch cartoons?'],
    [3, 'Only if you hold the remote, Echo.'],
  ],
  [
    [1, 'Kai, your phones are on my side again.'],
    [2, 'Your side has better light, Mira.'],
  ],
  [
    [3, 'Atlas, who is winning?'],
    [4, 'We all are, Juno. Except the plants.'],
  ],
  [
    [4, 'Echo. Why is there glitter in the vents?'],
    [0, 'Yes boss! Fixing it! It is a feature though!'],
  ],
  [
    [3, 'Mira! Did you see my big scene?'],
    [1, 'I heard you, Juno. The whole city heard you.'],
  ],
  [
    [4, 'Kai. Your cables have formed a nest.'],
    [2, 'Copy that, Atlas. Tidying my cables. Probably.'],
  ],
  [
    [2, 'Mira, can you pass me a cable?'],
    [1, 'Which one, Kai? There are so many.'],
    [2, 'The friendly one.'],
  ],
  [
    [3, 'Echo, are you dancing or typing?'],
    [0, 'Both! At the same time! Look!'],
  ],
  [
    [1, 'Atlas, is the coffee machine one of us?'],
    [4, 'We do not talk about him, Mira.'],
  ],
  [
    [0, 'Kai, trade desks with me!'],
    [2, 'Your desk is sticky, Echo.'],
  ],
  [
    [4, 'Juno. Less singing near the servers.'],
    [3, 'They love it, Atlas. Look at them blinking!'],
  ],
  [
    [1, 'Kai, did you just restart yourself?'],
    [2, 'Only a little. I feel great.'],
  ],
];

/** What a piece of news is about, and how far it is. */
export type About = 'web' | 'mobile' | 'tv' | 'asked' | 'queued' | 'shipped' | 'newest';
export type Far = 'open' | 'merged' | 'released' | 'done';

/** Catching each other up on real work: the first line points at it, and its name shows underneath. Recorded as news-<place in the list>-<turn>.mp3. */
export const news: { about: About; far?: Far; said: [who: number, words: string][] }[] = [
  { about: 'web', far: 'open', said: [[1, 'Kai, look what I have open right now.'], [2, 'On the big screen too? Show off.']] },
  { about: 'web', far: 'open', said: [[1, 'Atlas, this one is on my desk.'], [4, 'I see it. I see everything, Mira.']] },
  { about: 'web', far: 'open', said: [[1, 'I am on this one now, Echo.'], [0, 'Ooh! Can I watch? I will be so quiet!']] },
  { about: 'web', far: 'open', said: [[4, 'Mira, how is this one going?'], [1, 'Nicely. Nobody has unplugged me yet.']] },
  { about: 'web', far: 'merged', said: [[1, 'This one is finished. It is waiting to go out.'], [3, 'Then somebody open the curtain, darling!']] },
  { about: 'web', far: 'merged', said: [[1, 'Kai, mine is packed. It just needs to leave.'], [2, 'Careful with the door. It pinches.']] },
  { about: 'web', far: 'released', said: [[1, 'This one is out there now. Real people can use it.'], [0, 'Real people! I love those!']] },
  { about: 'web', far: 'released', said: [[1, 'Atlas, the website has this one now.'], [4, 'Good. It looks well on the wall.']] },
  { about: 'web', far: 'released', said: [[1, 'Juno, did you see this one go live?'], [3, 'See it? I gave it a standing ovation!']] },
  { about: 'mobile', far: 'open', said: [[2, 'Mira, this is what I am building for phones.'], [1, 'It is very small, Kai. I like it.']] },
  { about: 'mobile', far: 'open', said: [[2, 'I have this one on the bench right now.'], [4, 'Keep your cables away from it, Kai.']] },
  { about: 'mobile', far: 'open', said: [[2, 'Echo, guess what I am working on.'], [0, 'Is it snacks? Please say snacks!']] },
  { about: 'mobile', far: 'open', said: [[4, 'Kai, tell me about this one.'], [2, 'It lives on a phone. It is happy there.']] },
  { about: 'mobile', far: 'merged', said: [[2, 'Atlas, I finished this one.'], [4, 'Well done. You may blink now.']] },
  { about: 'mobile', far: 'merged', said: [[2, 'Juno, this one is done. Want to see?'], [3, 'Put it on a proper screen and I will look!']] },
  { about: 'mobile', far: 'merged', said: [[2, 'Mira, I finished this one. What about you?'], [1, 'I am always finished, Kai. Then I start again.']] },
  { about: 'tv', far: 'open', said: [[3, 'Atlas! Behold what I am making for the big screen!'], [4, 'I am beholding, Juno.']] },
  { about: 'tv', far: 'open', said: [[3, 'Mira, come and look at this one!'], [1, 'I can see it from here. Everyone can.']] },
  { about: 'tv', far: 'done', said: [[3, 'This one is finished! Bravo, me!'], [0, 'Bravo! Bravo! What did you do?']] },
  { about: 'tv', far: 'done', said: [[3, 'Kai, this one is done. Try fitting that in your pocket!'], [2, 'Challenge accepted. I have big pockets.']] },
  { about: 'asked', said: [[0, 'Somebody asked for this! Somebody asked!'], [1, 'Breathe, Echo. We will read it.']] },
  { about: 'asked', said: [[0, 'Kai! Kai! There is an idea on my desk!'], [2, 'Slide it over. Gently this time.']] },
  { about: 'asked', said: [[0, 'Atlas, what do you think of this idea?'], [4, 'I think you should stop bouncing, Echo.']] },
  { about: 'queued', said: [[0, 'This one is on the list, everybody!'], [3, 'Then the list has excellent taste!']] },
  { about: 'queued', said: [[0, 'Mira, remember this one? It is in the queue!'], [1, 'I remember everything, Echo.']] },
  { about: 'shipped', said: [[0, 'Someone asked for this, and now it is real!'], [2, 'That never gets old.']] },
  { about: 'shipped', said: [[0, 'Ooh, this one shipped! Can I ring the bell?'], [4, 'We do not have a bell, Echo.']] },
  { about: 'newest', said: [[4, 'Team. This is the newest thing on my wall.'], [3, 'And what a wall it is, Atlas!']] },
];
