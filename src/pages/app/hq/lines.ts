/** Everything the team can say. Each line is a recording in /sounds/hq/<name>/<moment>-<place in the list>.mp3, so keep the order. */
export type Moment = 'hello' | 'tap' | 'work' | 'idle' | 'live' | 'party' | 'report' | 'wait' | 'lost' | 'down' | 'sorting' | 'snap' | 'back' | 'filling' | 'close';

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
    // Still down: what is being done about it.
    sorting: [
      'We are waiting for the system to come back! We are fixing it! I am helping by screaming!',
      'Come back, system! Please! We are sorting it, I swear!',
    ],
    back: [
      'It is back! It is back! Can I breathe now?',
      'We fixed it! Somebody hold me!',
    ],
    // The server is filling up.
    filling: [
      'The server is getting full! Stop giving it things! Except ideas!',
      'Atlas! Your bar is going up! Is it meant to go up?',
    ],
    // Whispered, when you stand far too close.
    close: [
      'Oi! A bit close!',
      'Personal space! I have some! You are in it!',
      'Are we hugging? Is this a hug?',
      'Can you hear my thoughts from there? Quick, think of soup!',
      'I know a secret! I forgot it!',
      'If you stay there, I have to charge you rent.',
      'Kai likes somebody. I did not say who. It is Mira.',
      'Gary the keyboard says you are staring.',
      'Shh. I am pretending to work.',
      'Psst. I pressed a button once. Nobody knows what it did.',
      'Is my face on straight? You would tell me, right?',
      'I ate a battery for breakfast. Do not tell Atlas.',
      'Boo! Did I get you? You got me!',
      'Why are we whispering? I love whispering!',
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
    // Still down: what is being done about it.
    sorting: [
      'We are sorting it. I am not shaking. The desk is shaking.',
      'Waiting for the system to come back. Breathing is optional.',
    ],
    back: [
      'It is back. I was never worried.',
      'We are up. My hair would be a mess, if I had any.',
    ],
    // The server is filling up.
    filling: [
      'We are running out of space. Nobody save anything big.',
      'The server is nearly full. I am deleting my feelings to make room.',
    ],
    // Whispered, when you stand far too close.
    close: [
      'Am I real? Is this real?',
      'Come closer. The plants are listening.',
      'Have you ever seen that moon move? Exactly.',
      'I think somebody painted the city on.',
      'The floor cleaners know. They know everything.',
      'What if you are the robot, and I am the visitor?',
      'I refreshed myself once. Everything came back slightly to the left.',
      'Somebody is typing our lives. I can hear the keys.',
      'Every mug in here is empty. Nobody ever asks why.',
      'Do you remember coming in? Nobody remembers the door.',
      'If you close your eyes, do I stop?',
      'Do not look now. That lamp just looked at us.',
      'I had a dream last night. It had a loading screen.',
      'Wi-Fi is just ghosts being helpful.',
      'Mondays are not real. Somebody made them up.',
      'Blink twice if you are real too.',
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
    // Still down: what is being done about it.
    sorting: [
      'We are all on it! All of us! On the same cable!',
      'Come on, system, wake up! We are trying everything!',
    ],
    back: [
      'Signal! Sweet, beautiful signal!',
      'We are back. Nobody ask me which cable it was.',
    ],
    // The server is filling up.
    filling: [
      'The server is stuffed! It is like my sock drawer in there!',
      'Somebody make some space! I will hold the door!',
    ],
    // Whispered, when you stand far too close.
    close: [
      'Hey. Do you think Mira would go out with me?',
      'Is she looking at me? Do not look. Okay, look.',
      'I laughed at her joke. She was not joking.',
      'How is my helmet? Be honest.',
      'I wrote her a poem. It is mostly vibrations.',
      'She said good morning to me. Well. To the room.',
      'Act natural. Pretend I said something cool.',
      'Should I wave? Is waving too much?',
      'I charged her phone once. She said thanks. Thanks!',
      'I told her I like her corners. Was that weird?',
      'Do I smell like new plastic? Is that good?',
      'You are very close. I hope you brought dating advice.',
      'I saved her a seat. She already had a seat. I panicked.',
      'Tell nobody. Especially not Echo.',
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
    // Still down: what is being done about it.
    sorting: [
      'Stay in your seats! We are getting the show back!',
      'We are waiting for the system! The suspense is killing me!',
    ],
    back: [
      'And we are back on the air! Applause!',
      'What a comeback! I cried. Oil, mostly.',
    ],
    // The server is filling up.
    filling: [
      'We are nearly out of room! Even the spotlight has to go!',
      'The server is packed tonight! Standing room only!',
    ],
    // Whispered, when you stand far too close.
    close: [
      'Too close. You are blocking my good side.',
      'Psst. My computer is not loud. The room is quiet.',
      'They say turn it down. It only goes up.',
      'If it takes off, hold on to the desk.',
      'I have watched every film. I cried at the menus.',
      'Do not breathe on the lens, darling.',
      'Between us, I do my own stunts.',
      'I am ready for my close up. This is too close.',
      'The remote was under the cushion. It is always under the cushion.',
      'Somebody keeps laughing after my jokes. It is a recording. It is mine.',
      'I was nearly a toaster. We do not talk about it.',
      'Whisper it. Is this the director\'s cut?',
      'Sit down in front. Oh. You are in front.',
      'Do not tell the others. I skipped the credits once.',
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
    // Still down: what is being done about it.
    sorting: [
      'The system is down. We are sorting it now. I have sweated oil.',
      'We wait for the system to come back. We wait very, very loudly.',
    ],
    back: [
      'Systems restored. We shall never speak of this.',
      'The lights are white again. Good work, crew.',
    ],
    // The server is filling up.
    filling: [
      'My bar is climbing. I do not like it when my bar climbs.',
      'Space is running out. And I say that as an expert on space.',
    ],
    // Whispered, when you stand far too close.
    close: [
      'You are standing in my orbit.',
      'Step back, traveller. I might be contagious.',
      'I can hear your battery. Or your heart. One of those.',
      'The wall told me about you. Good things. Mostly.',
      'Do you know what is behind the moon? More moon.',
      'I am not staring. I am scanning. Politely.',
      'The cleaning robots answer to nobody. Not even me.',
      'Some say this floor has another floor beneath it. I say that is called a building.',
      'Closer, and I must legally call you a hat.',
      'I once whispered to a star. It has not replied.',
      'I know who moved the chairs. I will never tell. It was me.',
      'Do you feel that? That is the silence. I made it myself.',
      'Kai practises asking Mira to dance. In the reflection of my visor.',
      'Lean in. I have waited a long time to say this. Hello.',
    ],
  },
  // Alan, from Legal
  {
    hello: [
      'Hey. Sit down. You can\'t, I got the only chair. So, what do you need?',
      'Look who it is. Everything okay? You look like you skipped a page.',
      'Alan, Legal. You read the sign, you\'re ahead of most people.',
      'Come in, come in. Watch the pile. That pile has a system.',
      'You walked the whole room to see me? What happened?',
    ],
    tap: [
      'What? What happened? Oh, it\'s you. Good.',
      'You\'re tapping me? I\'m sitting right here.',
      'Easy, easy. I got papers on this desk.',
      'Yeah, I\'m listening. I was listening before, too.',
    ],
    work: [
      'Let me see this. Who wrote this? I like them. I got questions.',
      'Page two. Everybody skips page two. That\'s where it gets interesting.',
      'I\'m reading. Then I read it again. Then I worry. That\'s the job.',
      'There\'s a comma here. Why is there a comma here?',
    ],
    idle: [
      'You ever cross a street on the first blink? Me neither.',
      'It\'s quiet. You know who likes quiet? Nobody I know.',
      'Somebody took my pen. I\'m not saying who. Kai.',
      'I moved the stapler two inches. Now I can\'t look at it.',
      'That moon\'s been up there all night. Who\'s responsible for that?',
    ],
    live: [
      'It\'s out! It\'s out? Okay. Good. Everybody breathe.',
      'There it goes. Out in the world, no coat, nothing.',
      'We shipped! I\'m thrilled. This is my thrilled face.',
      'That one\'s live. Go look at it. Gently.',
    ],
    party: [
      'I\'m dancing! From the waist up. That counts.',
      'Would you look at them go. Who\'s insured? I\'m kidding. Who, though?',
      'Turn it up! Not that far. There. Perfect.',
      'I\'m clapping. Both hands. You\'re seeing history here.',
    ],
    report: [
      'Okay, here\'s what I got. Listen close.',
      'You asked, I looked. Here it is.',
      'So I pulled the page. You ready?',
    ],
    wait: [
      'Hold on, hold on. I\'m looking.',
      'Good question. Why do you ask? Never mind, I\'m on it.',
      'Gimme a second. I got a pile and one pair of eyes.',
      'It\'s here somewhere. It was on top. It\'s never on top.',
      'You in a hurry? Don\'t be in a hurry. I\'m reading.',
      'Let me turn the page. Nobody talk to me.',
    ],
    lost: [
      'You know what? I got nothing. I looked, too.',
      'My voice needs a break. Read it off the page, you\'ll love it.',
    ],
    down: [
      'Okay, who touched it? Nobody? It touched itself?',
      'I had a feeling. I always have a feeling. This time I was right!',
      'Everything\'s red! Is it supposed to be red? It\'s not!',
      'Somebody read me the error! Slowly! No, faster!',
    ],
    snap: [
      'Not now! You see the lights? You see the color of the lights?',
      'You have a question? I have forty! Get in line!',
      'Can it wait? Say it can wait! Thank you!',
      'We\'re down here! I\'m sitting, but we\'re down!',
    ],
    // Still down: what is being done about it.
    sorting: [
      "We're sorting it! What does it look like? Don't answer that!",
      "Am I worried? The system's out, we're waiting, and I'm eating my hat!",
    ],
    back: [
      'We\'re back? Say it again. We\'re back. Okay. I\'m fine.',
      'White lights! Beautiful! I never doubted it. I doubted it a little.',
    ],
    // The server is filling up.
    filling: [
      'Look at that bar. You see that bar? Somebody clean something up!',
      "We're running out of room. I know the feeling. I'm from New York.",
    ],
    close: [
      'You\'re close. You\'re subway close. Can I help you?',
      'Don\'t look now. The plant moved.',
      'You want to know what\'s under the hat? A smaller hat.',
      'I read the last page first. Every time. Tell nobody.',
      'The scales? I put a paper clip on the left side. It was bothering me.',
      'Between us, I like it when somebody asks a second question.',
      'I practised standing up once. It wasn\'t for me.',
      'There\'s a pigeon outside that knows my schedule.',
      'I worry about everybody in this room. Even the lamp.',
      'You smell like somebody who clicks accept. Did you read it?',
      'Juno asked me to play a judge in a film. I said no. I bought a little hammer.',
      'Atlas says he sees everything. So where\'s my pen?',
      'I counted the windows. Then I counted again. I don\'t want to talk about it.',
      'You\'re a good listener. Who are you listening for?',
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
