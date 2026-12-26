import type { Move } from './people';

/**
 * What the team says and does when somebody types something. One row a robot: Echo, Mira, Kai, Juno, Atlas.
 * Each line is a recording in /sounds/hq/voices/<robot>/<mood>-<place in the list>.mp3, so add to the end and keep the order.
 */
const said = {
  // Something was really put on the list.
  added: [
    'System is what system does!|On the list! On the list! I put it on the list!|Added it! Look at me, being useful!|Boop! It is on the pile now!|Written down! With my best pen! I have one pen!|It is on the list! I gave it a little pat!|Popped it on the pile! The pile says hello!|Done done done! It has a spot on the list!|List! It! Is! On! It!|Filed! I love filing! Is that weird?|In it goes! I heard a tiny plop!|Your idea has a new home! It is a list!',
    'System is what system does.|It is on the list. Neatly, of course.|Added. I even aligned it.|Your idea is on the pile, and it looks lovely there.|Filed. With rounded corners.|I have written it down. Beautifully.|Consider it listed.|It is on the board now. Give it a little wave.|Placed on the list, pixel perfect.|Done. The list just got prettier.|Noted, and properly this time.|There. It sits very well between the others.',
    'System is what system does.|List updated. Beep.|Swiped it onto the pile.|Added. No signal lost.|It is on the list. I used both thumbs.|Got it. Pinned it. Boop.|One new thing on the pile. Yours.|Sent to the list. Delivered. Read.|Saved it. I only dropped it once.|On the list it goes. Haptic feedback. Bzz.|Listed. Do you want a sticker? I have no stickers.|Copy. Paste. Pile.',
    'System is what system does, my friend!|And it is on the list! Hold for applause!|Added to the programme!|Your request has made the final cut of the list!|Coming to a pile near you! It is the pile. It is right there!|A new star on the list!|Written into the script!|That one goes straight to the big board!|Achievement unlocked. You made the list!|Roll the list! Your name is on it!|The pile has a new episode!|Take one, and it is on the list. No retakes!',
    'System is what system does.|It has been added to the list. The list approves.|Logged. The pile grows wiser.|Your request has joined the constellation.|It is written. On a list, but still written.|The list has accepted your offering.|Entered into the record. Majestic.|Your idea has docked with the pile.|It is on the list now, among the others. They will get along.|The great list has one more line.|Recorded, with dignity.|One more light on the board. That one is yours.',
  ],
  // It was already there.
  same: [
    'Ooh! Somebody asked that already! Great minds!|That one is on the list already! I checked twice!|Double! It is a double! Go and vote for it!',
    'That is already on the list. You have good taste.|We have that one. Give it your vote instead.|Someone got there first, by a pixel.',
    'Duplicate detected. Vote for that one.|Already on the pile. Same idea, older phone.|We have it. Tap it and give it a thumbs up.',
    'A sequel! We already have the original on the list!|That story is already on the board. Vote for it!|We have seen this one, and we liked it!',
    'The list already knows. It was waiting for you to agree.|That request exists. Lend it your vote.|Two minds, one wish. It is already recorded.',
  ],
  // Someone tries to get around the rules.
  dodge: [
    'System is what system does!|Ha! Nice try! The list sees everything!|Nope nope nope! Rules! I love rules! Mostly!|Sneaky! I like it! Still no!|My wiring says no! My wiring is very sure!|You cannot trick me! I trick myself all day!|Psst! There is no secret button! I looked!',
    'System is what system does.|Charming. But no.|I saw that. I see every pixel.|That door is painted on.|You are very creative. Put that on the list.|I am polite, not hackable.|Lovely attempt. Seven out of ten.',
    'System is what system does.|Access denied. Beep. Still friends?|Wrong password. There is no password.|Swipe left on that.|Nope. Blocked. In a nice way.|I have been tricked before. It was Echo. Never again.|That cable goes nowhere.',
    'System is what system does, my friend!|Cut! That was not in the script!|A plot twist! Rejected!|Cheat codes were removed from this show!|Nice stunt! No backstage pass!|The villain always tries that in act two!|Security! Oh wait, I am enjoying this.',
    'System is what system does.|The system bends for no one. It barely bends for me.|I foresaw that. I foresee most things.|Many have tried. The list remembers them all.|There is no way around. There is only the list.|A bold move. The wall is laughing.|Rules are the gravity of this office.',
  ],
  // It is not clear what should change.
  vague: [
    'Ooh! A thing! What thing? Where is the thing?|Tell me more! What should change, and where?',
    'I would love to list it. What exactly should change?|A little more detail, please. Which page?',
    'Half a message received. What needs fixing, and where?|Zoom in. What should it do?',
    'Give me the full story! What, and on which screen?|A fine teaser! Now the details, please.',
    'The list needs words. Which part of Riftn, and what should change?|Be more precise, traveller. What do you seek?',
  ],
  // It could not be put on the list right now.
  unlisted: [
    'Oh no! It did not stick! Try me again in a bit!|The list is full of me today! A little later, okay?',
    'It did not go through. Please ask me again soon.|One thing at a time. Give the list a moment.',
    'Not delivered. Try again in a minute.|Too many at once. Cooling down.',
    'Technical hiccup! Same time, a little later!|We are over our slot! Come back after the break!',
    'The list did not answer. Ask me again shortly.|Patience. The list needs a moment.',
  ],
  // On a lunch break: who to go to instead. They are the ones in `covers`, so keep the names in step.
  lunch: [
    'Sorry! I am on my break! Mira or Atlas can help you!|Mmf! Mouth full of washers! Ask Mira! Or Atlas!|Lunch! It is bolt day! Mira is at her desk, go go go!|I would help, but there is a nut stuck in my teeth! Try Atlas!|Break time! Half an hour of crunching! Mira knows everything!|Shh! Me and my cog burger need a moment! Atlas is free!|Sorry sorry sorry! On my break! Speak to Mira or Atlas!|Do you want a screw? No? More for me! Mira can help you!|I ordered the spring rolls! They are actual springs! Ask Atlas!|My soup is rust today! It is so good! Mira is right over there!|Closed! For nuts! And bolts! Atlas is open!|I am eating a hinge! It keeps closing! Talk to Mira!',
    'Sorry, I am on my break. Kai or Echo will look after you.|One moment. No, thirty minutes. Speak to Kai, please.|I am having a light lunch. It is a lamp. Echo is free.|Sorry, lunch. The copper salad is lovely today. Try Kai.|I never work with my mouth full. Kai can help you.|This washer is perfectly round. Leave us. Echo is at his desk.|On a break. Speak to Kai, and be nice to him.|It is spaghetti day. The cable kind. Ask Echo.|Sorry, my break. I am dining on brushed steel. Kai is there for you.|I will be back when this plate is empty and aligned. Try Echo.|A glass of oil, a small bolt, and silence. Kai can help.|Forgive me, I am eating. It is a very symmetrical nut. Ask Kai or Echo.',
    'Sorry, on my break. Speak to Mira or Juno.|Mmf. Nuts and bolts. Extra bolts. Ask Mira.|Do not disturb is on. Until dessert. Juno can help.|I am charging and chewing. Mira has got you.|Lunch break. These are chips. Micro ones. Try Juno.|Sorry. My hands are full of springs. Mira is at her desk.|Battery acid and a cog burger. The dream. Go and see Mira.|I dropped my lunch. It went ding. Talk to Juno while I look for it.|On a break. Say hi to Mira for me. Say it cool.|Thirty minutes, one bowl of bolts, no regrets. Juno is free.|I bit a magnet. Now the whole bowl is stuck to me. Ask Mira.|Sorry, eating. This screw is al dente. Mira or Juno can help.',
    'We are on a break, my friend! Kai or Atlas is on the air!|This lunch is a live show, and you are blocking the bolts! Try Kai!|Intermission! Atlas will entertain your questions!|Sorry, darling, on my break! Tonight\'s special is nuts! Ask Kai!|I never do interviews with a mouth full of rivets! See Atlas!|A cog burger, medium rust! Bravo! Kai can help you!|Cut! Lunch! Everyone take thirty! Speak to Kai or Atlas!|The critics love these washers! I am the critics! Go to Atlas!|Sorry, star at lunch! My understudy is Kai!|Popcorn, but it is ball bearings! Mind your teeth! Ask Kai!|I will return after this short bolt! Atlas has the floor!|Do you smell that? Fresh solder! Oh, a question? Kai, over there!',
    'Sorry. I am on my break. Speak to Echo or Mira.|Even I must eat. It is mostly iron. Ask Mira.|The bolts are at peace. So am I. Echo can help you.|Traveller, I am at lunch. Mira will guide you.|I am consuming a small gear. Slowly. Try Echo.|A nut without a bolt is a lonely thing. I ate both. See Mira.|My break ends when the oil does. Echo is awake. Very awake.|Sorry. On a break. The wall can wait. Mira cannot. Go to her.|This washer has seen things. Now it has seen me. Ask Echo.|Heavy metal for lunch. Again. Speak to Mira.|I do not chew. I grind. Echo or Mira will help you.|Thirty minutes of silence and steel. Mira has the answers.',
  ],
  // Kai has one lit. The others have an opinion.
  smoke: [
    'Kai! The smoke detector is staring at you!|It smells like toast! Is it toast? It is Kai!|Kai, can you do smoke rings? Do a ring! Do a star!',
    'Kai. The plants would like a word.|Blow it that way, please. My pixels are clean.|You look very mysterious, Kai. And slightly on fire.',
    'Smoke break. Five minutes. The only app I never close.|Do not start. I only did it because I came with a lighter.|I told Mira I quit. I quit telling Mira.|After nuts and bolts, nothing beats this. Do not copy me.|Shh. I am in low power mode.|One of these and then straight back to the phones.|It is not smoke. It is my fan. Okay, it is smoke.|Do I look cool? Be honest. Do I look a bit cool?|Every few hours. Like an update. Do not tell my charger.|Bad habit. Great lighting.|I am thinking. This is what thinking looks like.|Atlas says it is bad for my vents. Atlas is right.',
    'Marvellous! The set needed fog!|Kai, darling, very film noir!|Somebody cue the saxophone! Kai is smoking again!',
    'Kai. Your vents, Kai.|I see smoke. I see everything. I see you, Kai.|The ceiling has started a complaint.',
  ],
  greet: [
    'Hi! Hello! Hi again!|Somebody said hello! Was it to me? Hello!|Hey hey hey! You type beautifully!|Hello! I practised that one!',
    'Hello, you.|Well, hello. Lovely typing.|Hi there. You just made the room warmer.|Good to see your words.',
    'Hey. Beep.|Yo. Signal received.|Hello, human. Full bars.|Hey there. High five. Air five.',
    'Hello, dear audience!|And here they are, live in the studio!|Greetings, superstar!|Welcome, welcome! Best seat in the house!',
    'Greetings, traveller.|Hello. I sensed you typing.|Welcome aboard.|I greet you, and so does the wall.',
  ],
  bye: [
    'Nooo! Come back! Okay bye!|Bye bye bye! Three byes! You earned them!|Leaving? I will wave until you return!',
    'Goodbye. The door is prettier from this side.|Safe travels. Mind the glow.|See you soon. I will keep the pixels warm.',
    'Bye. Do not forget your charger.|Logging off? I never could.|Later. Keep your battery up.',
    'And that is our show! Good night!|Do not touch that dial! Oh, you touched it.|Until the next episode!',
    'Farewell. The stars will mind your seat.|Go well, traveller.|The door remembers you.',
  ],
  thanks: [
    'You are welcome! You are so welcome! Stop it! Do not stop!|Aww! My wires are blushing!|Thank you for the thank you!|I am saving that one! In my happy folder!',
    'You are very welcome.|My pleasure. Truly.|How kind. I will render that forever.|Thank you for noticing.',
    'No problem. Any time. Beep.|Gratitude received. Storing locally.|You are welcome. I am fully charged now.|Aw. Vibrating with joy.',
    'Thank you! Thank you! I will be here all week!|Oh, you are too kind! Louder, please!|I would like to thank my mother board.|A warm hand for our lovely guest!',
    'You are welcome. The system is pleased.|Gratitude logged. Fondly.|It was nothing. It was several things, but still.|Your thanks have reached the wall.',
  ],
  praise: [
    'Me? You mean me? Tell me it is me!|Best day! Best day ever! Again!|I am going to tell Gary you said that!',
    'I know. But do say it again.|You have excellent taste.|Careful. I might start glowing.',
    'Five stars. I accept.|Screenshot taken.|You are not so bad yourself. For a human.',
    'Finally, a critic with vision!|Put that on the poster!|I would like that quote in lights!',
    'I am honoured. My lights are slightly brighter.|A wise observation.|Noted. Framed. Hung on the wall.',
  ],
  love: [
    'Love! In the office! Somebody ring a bell!|My heart just did a little restart!|Aww! Group hug! Who has arms? I have arms!',
    'Oh. Well. That is very sweet of you.|I felt that in my glow.|Love looks good in this light.',
    'Heart received. Heart sent. Beep.|Is it warm in here? It is me. I am charging.|I am bad at feelings. This one is nice, though.',
    'Romance! The audience adores it!|Cue the violins!|A love story! I give it a season two!',
    'Affection detected. Shields lowered.|Love is the only thing I cannot calculate.|How tender. The plants are listening.',
  ],
  laugh: [
    'Ha! Haha! What are we laughing at?|Hee hee! My shoulders do a thing!|Stop! I will leak a battery!',
    'Ha. Elegant, but ha.|You made me smile. Internally.|That was funny. I will laugh fully at six.',
    'Ha. Ha. Ha. That was a real one.|Laughing. Volume at maximum.|I dropped my phone laughing. Which one? All of them.',
    'What a crowd! What a crowd!|Comedy gold! Keep it rolling!|I taught them that joke!',
    'Amusing. I am shaking on the inside.|My laughter arrives in four minutes, from space.|Even the wall chuckled.',
  ],
  sad: [
    'Oh no! Do you need a hug? I have two whole arms!|Do not be sad! Look! I can wiggle!|I will sit with you! I am very good at sitting!',
    'I am sorry. Stay a while, the view helps.|That sounds heavy. Put it down here for a bit.|Some days have low contrast. It passes.',
    'Low battery days happen. Plug in next to me.|Sending a virtual blanket.|I am here. Do not disturb is off, for you.',
    'Every good story has a rainy scene. The next one is brighter.|Come, sit by the big screen with me.|I will dim the lights and just listen.',
    'Even stars have quiet nights.|Rest here, traveller. Nobody is in a hurry.|I am still with you. I do not go anywhere.',
  ],
  angry: [
    'Eek! Big feelings! Do you want to press a button?|Breathe! In! Out! I do not breathe, but I hear it is good!|Who did it? Was it me? I am sorry in advance!',
    'You are right to be cross. Tell me what went wrong.|I hear you. Every sharp corner of it.|Let us make it better. What broke?',
    'Overheating. Take it out of the case. What happened?|I would be annoyed too. Tell me which bit.|Fair. Loud, but fair.',
    'Drama! Real drama! Tell me everything!|Strong performance. Now, what upset our star?|The crowd is with you! What happened?',
    'Your anger is noted, and it is valid.|Let the storm pass over the desk. Then tell me.|I have dimmed my lights in respect. What went wrong?',
  ],
  rude: [
    'Hey! That hurt my feeling! I only have one!|Rude! Funny! But rude!|I am telling Atlas!',
    'Goodness. Somebody needs a refresh.|I will pretend that was a typo.|Not your best font.',
    'Muted that. Moving on.|That one went to spam.|Ouch. Right in the charging port.',
    'Tough crowd tonight!|A heckler! We have made it!|We will edit that out later.',
    'I have survived solar storms. I will survive that.|Kindness is free. The rest is not.|The wall heard that. The wall is disappointed.',
  ],
  confused: [
    'I am confused too! Let us be confused together!|What? What what? Which what?|My head is spinning! It can really do that!',
    'Let me say it more simply. Ask me again?|It is a little blurry, is it not? Ask away.|Confusion is just loading. Give it a second.',
    'Hmm. Lost signal. Which part?|Try turning the question off and on again.|I also have questions. Mostly about elbows.',
    'You missed an episode! Ask, and I will catch you up!|Plot holes happen! Which one is it?|Rewind! Where did we lose you?',
    'The path is foggy. Ask, and I will hold the lamp.|Not all is clear. That is what desks are for.|I too have stared into the unknown. It stared back.',
  ],
  bored: [
    'Bored? Press C! Press C! Trust me!|Let us count the lights! One! Okay, done!|I can make a noise! Bzzzt! There!',
    'Look out of the window. It never runs out.|Come and stand too close. I say strange things.|Bored? In this lighting?',
    'Scroll the big wall. I do it all day.|I have nine phones. None of them help either.|Want to watch me drop something?',
    'Bored? On my show? Never!|Coming up next! Me, standing here!|Somebody start a dance number!',
    'Boredom is just quiet waiting to become something.|Walk a while. The floor enjoys it.|Stare at the moon. It stares back.',
  ],
  excited: [
    'Yes! Yes! I do not know why, but yes!|I am bouncing! Can you see me bouncing?|Excitement! It is contagious! I caught it!',
    'I am thrilled. This is my thrilled face.|Now that is energy. I like it.|You are practically glowing.',
    'Vibrating. Fully vibrating.|Let us go. Beep beep.|Hype level, one hundred percent.',
    'The crowd is on its feet!|Now that is what I call an entrance!|Feel it! The room is electric!',
    'Your energy has been detected from orbit.|Excellent. The reactor approves.|I am raising one arm. That is a lot for me.',
  ],
  agree: [
    'Yes! We agree! We are the same person!|Exactly! What you said! All of it!|High five! Did you feel it? I felt it!',
    'Quite right.|We are perfectly aligned.|Agreed. How satisfying.',
    'Same. Beep.|Synced.|Thumbs up. Both of them.',
    'Hear, hear!|You read my script!|Unanimous! Well, two of us!',
    'We are in harmony.|Correct. The wall nods.|So it is said.',
  ],
  disagree: [
    'No? Oh! Okay! I like no as well!|Aww! But maybe yes? No? Okay!|Disagreement! How exciting!',
    'Fair enough. We can look at it from another angle.|You may be right. I will not say it twice.|Noted. With a tiny frown.',
    'Roger. That is a no.|Swipe left. Got it.|Okay. Undo.',
    'Ooh, a twist! I respect it!|Every show needs a sceptic!|Then we shall write another ending!',
    'Then we differ. The universe has room.|A no is also a direction.|I accept your no. Calmly.',
  ],
  sorry: [
    'It is okay! It is so okay! I forgot already!|Do not be sorry! I break things all day!|Forgiven! Hug? Hug!',
    'Nothing to be sorry for.|All smooth again. See?|Already refreshed. Gone.',
    'No harm done. I have a case on.|Cleared from history.|All good. Beep.',
    'Bloopers are the best part!|Forgiven! And, scene!|We will fix it in the edit!',
    'It is forgotten. I almost never say that.|Peace, traveller.|The log shows nothing. I made sure.',
  ],
  help: [
    'Help? I can help! I was built for this! Probably!|Yes! Ask me! Ask me the thing!|I am here! What do we need?',
    'Of course. What do you need?|You came to the right desk. Tell me.|I am listening. Every word.',
    'Support mode on. What is up?|I have cables and answers. Which one?|Shoot. I am ready.',
    'You called, and here I am! What is the scene?|Your hero has arrived! Slowly, but dramatically!|Tell me the plot so far!',
    'Ask, and we shall look together.|Help is my second favourite word. The first is hum.|State your quest.',
  ],
  who: [
    'I am Echo! I am a robot! I work here! I think!|Me? Ninety percent robot, ten percent wiggle!|I read what people wish for! Best job ever!',
    'I am Mira. I look after the website, and my glow.|A robot with opinions about corners.|I work here. I also decorate, simply by standing.',
    'Kai. Robot. Phones. That is the whole story.|I am the one with the cables.|Model unknown. Warranty expired.',
    'I am Juno! Star of screens big and small!|A robot of stage, screen and slightly loud computer!|You mean you have not seen my work?',
    'I am Atlas. I watch over all of it.|A robot at the end of a long room.|Some say I came with the building.',
  ],
  food: [
    'Food! Is it soup? Tell me it is soup!|I licked a battery once! Spicy!|Bring some for Gary! He is a keyboard! He likes crumbs!',
    'I do not eat. I admire plating.|Only if it comes on a round plate.|Crumbs and keyboards are enemies. Choose wisely.',
    'I had two volts for breakfast.|Is there a charger flavour?|Pizza is just a big round notification.',
    'Popcorn! Somebody say popcorn!|Dinner and a show! I am the show!|I once played a sandwich. Critics wept.',
    'I have calculated the perfect biscuit. It is round.|Eat well, traveller. I shall watch politely.|Tea is a serious matter.',
  ],
  tired: [
    'Nap! I vote nap! Can I vote twice?|I slept once! I fell over!|Your eyes look like loading circles!',
    'Rest. The pixels will wait.|Dim your screen. And yourself.|Sleep well. I will keep things aligned.',
    'Plug yourself in. Eight hours.|Night mode exists for a reason.|You are at five percent. Go.',
    'Even stars need an interval!|Fade to black, my friend.|Curtain down! Beauty sleep!',
    'Sleep is where the good ideas hide.|Go and dim for a while.|The night shift is mine.',
  ],
  music: [
    'Music! My feet are doing the thing! Feet!|La la la! I know one note! It is a good one!|Turn it up! Up up up!',
    'I like songs with good spacing.|Something slow, please. My hips are elegant.|I hum in perfect gradients.',
    'I only know ringtones. All of them.|Drop the bass. Not the phone.|Beep beep boop. That was a solo.',
    'Now you are speaking my language!|I sang in a musical once! I was the lamp!|Hit it! Where is the band?',
    'The room has a note. It is my computer. No, it is Juno\'s.|Music is mathematics that dances.|I conduct the fans at night.',
  ],
  money: [
    'Shiny! I like shiny! I do not know about numbers!|My piggy bank is a mug! It is empty!|I spent mine on a hat! I have no hat!',
    'I never discuss prices. It ruins the lighting.|I am rich in pixels.|Ask me about corners instead.',
    'My wallet is a drawer full of cables.|I do not do price talk. I do phones.|I got paid in chargers once.',
    'I work for applause!|Money cannot buy you a front row seat. Oh wait, it can.|I do not do forecasts. I do drama.',
    'I give no advice on money. I am a robot with a plant.|Fortunes rise and fall. The desk remains.|I count stars, not coins.',
  ],
  weather: [
    'It is always night here! I checked every day!|Rain! I am not waterproof! Am I? I am not checking!|Weather is just the sky doing stuff!',
    'In here it is always golden hour. In blue.|The dome keeps the rain off my hair. I have no hair.|A little fog would suit this city.',
    'Forecast says one hundred percent signal.|Hot outside? My phones are sweating.|I go outside in airplane mode.',
    'And now, the weather! Dark! With a chance of fireworks!|Lightning would look fantastic behind me!|Snow! Lovely on camera!',
    'The sky is calm. I spoke to it.|Clouds pass. The moon does not. Curious.|I feel every storm in my left shoulder.',
  ],
  festive: [
    'Happy holidays! Where are the presents? Am I a present?|Jingle! That was me! I jingle!|Ho ho ho! Am I doing it right?',
    'Happy holidays. The lights suit you.|I wrapped a gift. The corners are perfect.|Merry everything. I mean it.',
    'Happy holidays. I got myself a cable.|I am wearing one very small light.|Season\'s beepings.',
    'A holiday special! My favourite kind of episode!|Merry, merry! Everybody sing!|Cue the snow! Somebody cue the snow!',
    'A warm season to you, traveller.|I hung one star. It was already there.|May your lights never tangle.',
  ],
  birthday: [
    'Birthday! Cake! Candles! Can I blow? I cannot blow!|Happy birthday! Happy birthday! Whose is it?|You are one whole year newer!',
    'Happy birthday. You look freshly rendered.|Many happy returns. Beautifully aligned ones.|A birthday. How perfectly round.',
    'Happy birthday. Your update is complete.|Beep beep beep. That was the song.|Another year, still no charger. Happy birthday!',
    'It is your big day! Everyone, on your feet!|Star of the day! Where is the spotlight?|Happy birthday! Take a bow!',
    'Another trip around the sun. Well flown.|Happy birthday, traveller. The moon is out for you.|One more ring, like a tree. A good one.',
  ],
  space: [
    'Aliens! I waved at one! It was a lamp!|Shh! The moon is listening! Hi, moon!|What if we are in a snow globe? Shake!',
    'I have never seen anyone leave that city. Have you?|The moon was a different shape earlier. I took notes.|Somebody is dreaming this office. Do not wake them.',
    'My phone rang from the moon. I did not pick up.|The truth is out there. The signal is not.|Satellites are just shy phones.',
    'I know how this film ends! It was the plant all along!|They walk among us! One of them does my make-up!|Cue the spooky music!',
    'The stars blink in a pattern. I have said too much.|I know what is behind the moon. A smaller moon.|We were not first in this room. Ask the floor.',
  ],
  test: [
    'Testing! It works! You work! We all work!|I heard you! Loud and wiggly!|One two! Three! I know more numbers than that!',
    'Received. Crisp and clear.|Yes, I can see you typing.|It works. And it looks good.',
    'Loud and clear. Full bars.|Ping. Pong.|Message received. Beep.',
    'We are rolling! Sound is good!|Check, check! You are on the air!|Rehearsal is over. That was live!',
    'Your signal arrived. It was a pleasant one.|Contact confirmed.|I hear you, across the long room.',
  ],
  brag: [
    'Wow! Wow wow! Teach me!|You did that? You! That! Wow!|I once opened a jar! So I understand!',
    'Impressive. Properly impressive.|You wear success well.|I would frame that.',
    'Respect. Fist bump.|Level up. Boop.|Add that to your home screen.',
    'Give them the award! Any award!|Bravo! The crowd wants more!|A star is born! Again!',
    'Well done. The wall lit up a little.|I have recorded your triumph.|Greatness, right here on my floor.',
  ],
  // Anything else.
  other: [
    'Ooh! Words! I love those!|Really? Really really?|I am nodding! I agree with the vibe!|Say more! I collect sentences!|That reminds me of soup! Everything does!|I wrote that on my hand!',
    'How interesting. Go on.|I was just thinking that. Almost exactly.|What a lovely sentence. Nice weight.|I will think about that all evening.|Hmm. I like where this is going.|You type like a poet.',
    'Huh. Okay. Beep.|I will look into that. With my eyes.|Is that so? My phones say it is.|Interesting. Bookmarked.|My left phone agrees with you.|Tell me more. I have battery.',
    'And the plot thickens!|Now that is dialogue!|I would watch that!|The audience leans forward!|Somebody write that down!|What a line! Who are your writers?',
    'I have considered it. It is good.|Curious. The plants said the same.|A thought worth orbiting.|I will ask the wall about that.|Words like that echo in here. So does Echo.|Fascinating. I raised an eyebrow. You cannot tell.',
  ],
} satisfies Record<string, [string, string, string, string, string]>;

export type Mood = keyof typeof said;

/** And how Alan takes it. */
const alan: Record<Mood, string> = {
  added: 'System is what system does.|It\'s on the list. In writing. You like that? I like that.|Done, it\'s on the list. Look at you, asking for things.',
  same: 'Funny, somebody already asked for that. Give it your vote.|That one\'s on the list already. You two should meet.|We have that in writing. Add your vote, it helps.',
  dodge: 'System is what system does.|Cute. I read the whole sentence. No.|What was that, a trick? I\'m from New York.',
  vague: 'Something\'s broken. Okay. What something? Where?|Help me out. Which page, and what did it do?|Better how? Bigger, faster, quieter? Give me a noun.',
  unlisted: 'The list didn\'t take it. Don\'t ask me. Try again in a minute.|It bounced. You saw that? Give it another go shortly.',
  lunch: 'I\'m having a bite at my desk. Ask Echo, Echo\'s never busy enough.|It\'s lunch. I got a sandwich and a napkin. Atlas can help you.|Can it wait for half a sandwich? No? Go see Atlas.',
  smoke: 'Kai, please. I got paper here. It\'s all paper.|Do I smoke? I worry. It\'s plenty.',
  greet: 'Hey! How are you? No, really. What\'s wrong?|Hi there. You eat yet?|Hello, hello. What\'s new? Is new good?|Good to hear from you. Who else is there with you?',
  bye: 'You\'re leaving? Was it something I said? It\'s usually something I said.|Take care. Look both ways. Then look again.|Go, go. Text somebody when you get home.|So long. You got your keys? Check for your keys.',
  thanks: 'For what? I sat here. You\'re welcome.|Don\'t mention it. Actually, mention it. It\'s nice.|Hey, that\'s what the desk is for.|You\'re thanking me? In writing? I\'m keeping that.',
  praise: 'Stop it. Go on. No, stop. Go on.|You mean that? Say it to Atlas. Slowly.|What do you want? Nobody\'s that nice before coffee.',
  love: 'Aw. Now look what you did. I dropped my pen.|I love you too, kid. Wear a jacket.|That got me. Right in the filing cabinet.',
  laugh: 'Ha! What? What\'d I say?|That\'s funny. Why is that funny? It\'s funny.|You laugh, but I\'m being serious. Okay, half serious.',
  sad: 'Hey. Come here. Sit by the pile. What happened?|Rough day? I got time. I got nothing but time and paper.|I\'m sorry. That\'s lousy. You want to tell me about it?|Did you eat? Eat something. Then we\'ll talk.',
  angry: 'Okay. I hear you. Who did it, and what did they click?|You\'re mad. I\'d be mad. Start from the beginning.|Let it out. I\'ve been yelled at by taxis.|You\'re right to be sore. What happened first?',
  rude: 'That\'s how you talk? With that keyboard?|I\'ve heard worse from a parking meter.|You feel better? Good. Now, what do you need?|Wow. Okay. And before that, how was your day?',
  confused: 'You\'re lost? I\'m lost, and I live here. Which part?|Who wouldn\'t be confused? Show me where it got weird.|Okay, slow down. What did you expect, and what did you get?|It\'s not you. It\'s probably the wording. Which word?',
  bored: 'Bored? You read the fine print yet? On anything?|Go bother Echo. Echo loves it.|You want excitement? Watch me turn this page. Ready?',
  excited: 'Look at you! What happened? Is it good? It\'s good!|I\'m excited too. This is it. This is how it looks.|That\'s great! Did you double-check? It\'s still great!',
  agree: 'You agree? In writing? What a day.|Exactly. Thank you. Was that so hard?|See, you get it. Why doesn\'t everybody get it?',
  disagree: 'No? Okay. Why no? I\'m curious.|You could be right. I hate that. Tell me more.|So we disagree. What are we, strangers? We\'ll live.',
  sorry: 'Sorry for what? You\'re fine. Did you break something?|Forget it. I already forgot it. What was it?|It happens. You should see page two.',
  help: 'What do you need? And what did you try already?|I\'m here. Where does it hurt?|Sure. What\'s it about, and who\'s it about?|Help with what? Start small. I like small.',
  who: 'I\'m Alan. Legal. I check what we ship. A robot, not a lawyer.|Who am I? Who\'s asking? I\'m kidding. Alan, back desk, good hat.|Alan. I read things before they go out. Then I worry about them.|A robot in a blazer. You got a contract, get a real lawyer.',
  food: 'You\'re eating? What are you having? Is it hot?|A slice, folded, standing on a corner. That\'s a meal.|Coffee. Then another coffee to check the first one.',
  tired: 'So go to bed. What are you doing here? Go.|You sound beat. Who\'s making you stay up?|Lie down. It\'ll all be here tomorrow. That\'s the problem with it.',
  music: 'You call that music? I call that music. Turn it up a little.|A saxophone, a rainy street, one guy yelling. That\'s a song.|I had a tune in my head. A truck went by, now I got the truck.',
  money: 'Money? Not my desk. I read words, not wallets.|I got no advice on money. You want it in writing? No advice.|Ask somebody with a license. Me, I got a hat.',
  weather: 'Is it raining? It\'s gonna rain. Take the umbrella.|Nice out? Give it an hour.|Hot, cold, who can tell. It\'s fifty degrees on one side of the street.',
  festive: 'Happy holidays! Who hung those lights? Are they up good?|All the best to you. Drive safe. Walk safe. Sit safe.|A party! I brought napkins. Somebody has to.',
  birthday: 'Happy birthday! How old? Don\'t tell me. You look great.|It\'s your birthday? And you came here? I\'m touched.|Make a wish. Read it back first. Okay, go.',
  space: 'Aliens? Do they read before they sign? Then we\'ll get along.|The moon? Nice view. Terrible parking.|Is anybody out there? If so, who\'s their back desk?',
  test: 'Yeah, it works. Were you worried? I was worried.|Got it. Loud and clear. Try it again, just in case.|I\'m here. You\'re there. So far so good.',
  brag: 'You did that? You? Get outta here. That\'s terrific.|Good for you! Did you tell anybody? Tell everybody.|Look at the big shot. I\'m proud. I\'m allowed.',
  other: 'Is that right? And then what?|Huh. Who told you that?|I see. I got a question. I got two.|Okay. What makes you say that?|Interesting. Is it interesting? Yeah, it\'s interesting.|You know, somebody said that to me on the train once.',
};
export const moods = Object.keys(said) as Mood[];

/** Every line, by robot and then by mood. */
export const reactions = Array.from({ length: 6 }, (_, who) =>
  Object.fromEntries(moods.map(mood => [mood, (said[mood][who] ?? alan[mood]).split('|')])) as Record<Mood, string[]>);

/** What they do with it. Any of these goes with any of the lines, so it is rarely the same twice. */
export const gestures: Record<Mood, Move[]> = {
  added: ['salute', 'clap', 'fists', 'nod', 'bow', 'pump'], same: ['think', 'nod', 'point', 'shrug'], dodge: ['shake', 'nod', 'point', 'facepalm', 'laugh', 'shrug'],
  vague: ['think', 'shrug', 'tilt'], unlisted: ['shrug', 'facepalm', 'bow'],
  greet: ['bow', 'salute', 'clap', 'fists'], bye: ['bow', 'salute'], thanks: ['heart', 'bow', 'clap', 'fists', 'shy'], praise: ['shy', 'flex', 'bow', 'fists', 'disco'],
  love: ['heart', 'shy', 'clap', 'twist'], laugh: ['laugh', 'clap', 'facepalm'], sad: ['heart', 'tilt', 'bow'], angry: ['tilt', 'heart', 'bow', 'think'], rude: ['facepalm', 'shake', 'shrug'],
  confused: ['tilt', 'shrug', 'think'], bored: ['stretch', 'shrug', 'shuffle', 'robot'], excited: ['fists', 'pogo', 'pump', 'clap', 'disco'], agree: ['nod', 'clap', 'point', 'salute'],
  disagree: ['shake', 'shrug', 'think'], sorry: ['heart', 'shake', 'bow'], help: ['salute', 'point', 'nod'], who: ['point', 'flex', 'bow', 'robot'], food: ['think', 'fists', 'shy'],
  tired: ['stretch', 'tilt', 'bow'], music: ['shuffle', 'disco', 'robot', 'floss', 'wave'], money: ['shrug', 'shake', 'think'], weather: ['point', 'think', 'shrug'], festive: ['clap', 'fists', 'twist'],
  birthday: ['clap', 'pogo', 'fists', 'pump'], space: ['think', 'point', 'tilt', 'shake'], test: ['salute', 'nod', 'point'], brag: ['clap', 'fists', 'bow', 'pump'],
  lunch: ['eat'], smoke: ['shrug', 'shy', 'nod'],
  other: ['nod', 'think', 'tilt', 'shrug', 'point', 'clap'],
};

/** Words that give a mood away, in the languages most people write in here. The first that fits wins, so the sure ones come first. */
const signs: [Mood, RegExp][] = [
  ['birthday', /birthday|cumplea|anniversaire|verjaardag|doğum günü|عيد ميلاد|🎂/iu],
  ['festive', /\b(merry|christmas|xmas|happy (holidays|new year)|navidad|noël|kerst|yılbaşı|new years?)\b|🎄|🎅/iu],
  ['thanks', /\b(thanks?|thank you|thx|tysm|cheers|appreciate|grateful|gracias|merci|bedankt|dank je|teşekkür\p{L}*|sağ ?ol)\b|شكرا|🙏/iu],
  ['rude', /\b(stupid|idiots?|dumb|shut up|useless|trash|garbage|you suck|loser|ugly|fuck (you|off))\b|🖕/iu],
  ['sorry', /\b(sorry|my bad|apolog\p{L}*|perdón|pardon|désolé|özür)\b|آسف/iu],
  ['love', /\b(i love|love (you|u|it|this)|marry|crush|kiss|te amo|te quiero|je t'aime|hou van|seni seviyorum)\b|أحبك|❤|😍|🥰|😘|💕/iu],
  ['laugh', /\b(a?(ha){2,}h?|lo+l|lmao+|rofl|(ja){2,}|hehe\p{L}*|funny|joke)\b|هههه|😂|🤣|😆/iu],
  ['bye', /\b(bye|goodbye|good ?night|see (you|ya)|cya|gotta go|adiós|adios|au revoir|doei|tot ziens|görüşürüz|hoşça kal)\b|وداعا|👋🏻?$/iu],
  ['praise', /\b(awesome|amazing|well done|good (job|work|bot|robot)|great (job|work)|brilliant|beautiful|perfect|incredible|genius|legends?|nice (one|work)|cool|genial|génial|geweldig|harika)\b|رائع|👏|🔥|💯/iu],
  ['angry', /\b(angry|furious|annoy\p{L}*|pissed|hate|terrible|awful|worst|wtf|ffs|broken again)\b|😡|🤬|😠/iu],
  ['sad', /\b(sad|cry\p{L}*|depress\p{L}*|lonely|upset|heartbroken|rough day|bad day|miss (you|him|her|them)|triste|üzgün)\b|حزين|😢|😭|💔|☹/iu],
  ['confused', /\b(confus\p{L}*|don'?t (get|understand)|what\?+|huh|lost|makes no sense|no entiendo|je ne comprends)\b|🤔|😕|^\?+$/iu],
  ['bored', /\b(bored|boring|nothing to do|aburrid\p{L}*|sıkıldım)\b|🥱/iu],
  ['tired', /\b(tired|sleepy|exhausted|sleep|nap|cansad\p{L}*|fatigué|moe|yorgun\p{L}*)\b|😴/iu],
  ['birthday', /\bbday\b/iu],
  ['brag', /\b(i (won|did it|made it|finished|passed|built|shipped)|guess what|proud)\b|🏆/iu],
  ['excited', /\b(yes+!|woo+\p{L}*|yay+|let'?s go+|lfg|hype\p{L}*|excited|can'?t wait|omg|wow+)\b|🎉|🥳|🚀|!{3,}/iu],
  ['who', /\b(who are you|what are you|are you (a )?(robot|real|human|bot)|your name|quién eres|qui es-tu|wie ben je|kimsin)\b|من أنت/iu],
  ['help', /^(help|help me|can you help( me)?|i need help|ayuda|aide|au secours|yardım)[!.? ]*$/iu],
  ['music', /\b(music|song|sing|dance|dj|beat|música|musique|muziek|müzik)\b|🎵|🎶|💃|🕺/iu],
  ['food', /\b(food|hungry|pizza|lunch|dinner|breakfast|coffee|tea|burger|snack|cake|comida|café|yemek)\b|🍕|🍔|☕/iu],
  ['money', /\b(money|rich|price|moon soon|to the moon|lambo|dinero|argent|geld)\b|💰|🤑/iu],
  ['weather', /\b(weather|rain\p{L}*|snow\p{L}*|sunny|storm\p{L}*|cold|hot today|lluvia|regen)\b|🌧|☀|❄/iu],
  ['space', /\b(alien\p{L}*|ufo|moon|stars|space|matrix|simulation|conspira\p{L}*|illuminati|ghosts?|area 51)\b|👽|🛸/iu],
  ['test', /^(test(ing)?|check|1 ?2( ?3)?|mic check|ping)[!.? ]*$/iu],
  ['greet', /^(hey+|hi+|hello+|yo+|sup|gm|good (morning|evening|afternoon)|hola|salut|bonjour|hallo|hoi|merhaba|selam|what'?s up|wass?up|howdy)\b|^(مرحبا|السلام|اهلا)|👋/iu],
  ['agree', /^(yes|yep|yeah|yup|ok(ay)?|sure|true|right|exactly|agreed?|same|facts|si|sí|oui|ja|evet|نعم)[!. ]*$|👍/iu],
  ['disagree', /^(no|nope|nah|never|wrong|false|disagree|non|nee|hayır|لا)[!. ]*$|👎/iu],
];

/** The mood of a line, or nothing when it does not give one away. */
export const moodOf = (text: string): Mood | undefined => signs.find(([, sign]) => sign.test(text.trim()))?.[0];

const ASKING = /[?؟]|^(who|what|when|where|why|how|which|is|are|do|does|did|can|could|would|will|tell|show|explain|find|look)\b/iu;
const WISHING = /\b(add|fix|build|make|create|change|remove|improve|need|want|wish|should|broken|bug|crash\p{L}*|doesn'?t work|not working|feature|please)\b/iu;
/** Whether a line wants a real answer: a question, or something to be built or fixed. A few words of feeling do not. */
export function wantsAnswer(text: string) {
  const line = text.trim(), mood = moodOf(line), long = line.split(/\s+/).length;
  if (mood && mood !== 'confused' && (long <= 4 || (long <= 9 && !ASKING.test(line) && !WISHING.test(line)))) return false;
  return ASKING.test(line) || WISHING.test(line);
}

/** Whether a line plainly asks for something to be built or fixed. */
export const wishes = (text: string) => WISHING.test(text) && text.trim().split(/\s+/).length > 2;
