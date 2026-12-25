import json,os
out='/tmp/claude-0/s/818221782232/scratchpad/audit/out2';os.makedirs(out,exist_ok=True)
F=[('johnstown','JOHNSTOWN','24-johnstown-flood-v5','the Johnstown Flood of 31 May 1889 in western Pennsylvania, USA: an old earth dam above a steel town fails in heavy rain',
'''1840s-1890 western Pennsylvania. Steep green wooded hills, narrow valleys, brown rivers, soot. Wooden houses with porches, church steeples, brick mills with tall chimneys. Oil and gas lamps, no electric street light. Men: wool jackets, waistcoats, braces, caps or bowler hats, moustaches; rich men: top hats, frock coats. Women: long dark dresses, high collars, hair up. Horses, wagons, American steam locomotives with tall funnels and wooden carriages. Telegraph, not telephone.
NEVER: cars, asphalt, concrete, plastic, hard hats, safety vests, electric wires in streets, modern glass.'''),
('stfrancis','ST-FRANCIS','25-st-francis-dam-v5','the St. Francis Dam failure, 12 March 1928, in a canyon north of Los Angeles, California',
'''1870s-1929 southern California, most scenes 1924-1928. Dry canyons, sagebrush, oaks, citrus orchards, dust, clear hard light; nights very dark. 1920s black cars, wooden power poles, canvas tents, small wooden cottages. Men: dark three-piece suits and fedoras, or work shirts, braces, flat caps; women: 1920s dresses, short waved hair. Candlestick and wall telephones, plug switchboards.
NEVER: hard hats, safety vests, modern machines, plastic, steel lattice of modern type, LED light, freeway.'''),
('teton','TETON','23-teton-dam-v5','the Teton Dam failure, 5 June 1976, in a canyon in eastern Idaho, USA',
'''1964-1977 eastern Idaho, most scenes 1972-1976. Narrow canyon of pale grey-brown volcanic rock, sagebrush, flat potato and wheat farmland, big sky, far snowy mountains. 1970s pickup trucks and sedans, yellow bulldozers and scrapers of that time. Men: denim, plaid or work shirts, plain white, yellow or silver hard hats, sideburns; offices with metal desks, typewriters, rotary telephones, ashtrays, wood panelling.
NEVER: safety vests, modern machines with glass cabins, computers, mobile phones, digital displays, drones, LED light.'''),
('oldriver','OLD-RIVER','22-old-river-control-v5','the Old River Control Structure on the Mississippi River in Louisiana, USA, which nearly failed in the flood of April 1973',
'''Louisiana lowland: flat, green, humid, willow and cypress trees, Spanish moss, brown silt-heavy rivers, grass levees, wide pale sky, haze. NO hills, NO mountains, NO rock cliffs, anywhere. Each scene names its own year: 1830s (wooden steamboats, axes, mules), 1920s, 1940s-1960s (steam and diesel cranes, plain work clothes, simple hard hats), 1973 (1970s cars, plain hard hats, denim, two-way radio), 1980s, today.
NEVER: safety vests before the 1990s, modern cars or machines in older scenes, clear blue river water, mountains.'''),
('deepwater','DEEPWATER','26-deepwater-horizon-v5','the Deepwater Horizon blowout, 20 April 2010, Gulf of Mexico, about forty miles off Louisiana',
'''April-September 2010, Gulf of Mexico. Night scenes: calm warm sea, stars, sodium and white deck lamps on wet steel. Workers: plain coveralls in dark blue, red or grey, plain hard hats, safety glasses, steel-toe boots, gloves. Ship interiors: painted steel corridors, narrow cabins, gauges, small monitors of that time. The sea floor is a mile down: total darkness, only robot lamp light, pale silt, no sunlight, no coral, no fish swarms.
NEVER: company names or logos, touch-screen walls, futuristic blue holograms, storm on the night of the accident, sunlight on the deep sea floor.''')]
IMG='''YOU ARE THE PICTURE MAKER FOR A WORLD-CLASS DOCUMENTARY. READ ALL OF THIS FIRST, THEN START.

WHAT IT IS FOR
These pictures go into a 23-minute YouTube documentary in English for viewers in the USA, about {about}.
Each picture stands on screen for about 4 seconds while a narrator says the line written with it. The viewer must understand the picture in one second. Every picture is shown with the small label "Illustration": it helps the story, it never pretends to be a real photograph of the event.

HOW WE WORK TOGETHER
I give you the idea, the time and what must be true. You are the expert for the rest: composition, light, lens, bodies, hands, materials, perspective. For each scene first write your own complete, detailed prompt, with everything I may have forgotten, then make the picture. If one of my words would make the picture worse or physically wrong, correct it and tell me in one short line.

FORMAT
- Wide 16:9, the highest resolution you can make (at least 1920 x 1080 if possible).
- 3 different pictures for every scene: (1) wider, with the place, (2) closer, (3) an unusual but clear angle. Not three copies of one picture. For scenes marked "Macro" or "Tabletop": three different angles and lights.
- Main subject inside the middle 80 % of the frame. The bottom fifth stays calm: subtitles stand there. No borders, no frames, no collage.
- Work in order, 5 scenes in each message, and write the scene number above its pictures. Then wait for my "next".

THE LOOK
A frame from an expensive historical film, shot by a documentary cameraman: real light from one clear source, soft contrast, deep but readable shadows, natural muted colours, true textures (wet wood, rust, mud, wool, paper), a little film grain, real depth.
NOT wanted: orange sunset in every picture, glowing HDR, plastic skin, too clean clothes, everything sharp, fantasy light, people posing or looking into the camera, giant explosions that the scene does not ask for.
Vary the light over the set: grey day, rain, early morning, lamp light, night.

THE TIME AND PLACE MUST BE RIGHT
{era}

NEVER IN ANY PICTURE
- Readable words, letters, numbers, signs, logos, brand names, watermarks. Paper, dials and screens may have marks, but too soft or turned away to read. (A clock may show its hands.)
- The face of a real, known person. People are anonymous: seen from behind, from the side, in silhouette, far away, or only their hands.
- Dead or badly injured people, blood, bodies, crying children.
- The whole real structure of this story (the dam, the rig, the bridge) from outside. We have true photographs of it. Show parts, edges, hands, water, rooms, landscape.

CHECK EVERY PICTURE YOURSELF BEFORE YOU SHOW IT
1. Hands: five fingers, normal thickness, both hands of one person equal, holding things in a possible way. 2. Arms, legs, eyes, teeth, ears natural; no extra or melted people in the background. 3. Tools, wheels, ropes, rails, ladders, chairs: complete, straight, connected, usable. 4. Water, smoke, fire and falling things obey gravity; one direction of light and shadow. 5. Nothing from the wrong time (list above). 6. No readable text. 7. It shows exactly what the line says, at one look.
If a picture fails one point, do not show it: make it again. If it fails twice, change the angle so the difficult part is not in the frame (for example show the letter, not the fingers). Fewer good pictures are better than many bad ones.

THE SCENES ("Line" = the words the narrator says at that moment)
'''
CLIP='''YOU ARE THE CAMERAMAN FOR A WORLD-CLASS DOCUMENTARY. READ ALL OF THIS FIRST, THEN START.

WHAT IT IS FOR
These video clips go into a 23-minute YouTube documentary in English for viewers in the USA, about {about}.
A narrator says the line written with the clip. Every clip is shown with the small label "Illustration": it helps the story, it never pretends to be real film of the event.

LENGTH: EVERY CLIP IS EXACTLY 10 SECONDS. PLAN ALL 10 SECONDS.
- One single unbroken shot. No cut, no fade, no second scene, no jump.
- One simple action that needs the full ten seconds. It is spread evenly, never finished after two seconds and then nothing.
- Each scene gives you three moments: START (0-3 s) | MIDDLE (3-7 s) | END (7-10 s). They flow into each other as one movement at natural speed. No time-lapse, no speed change, unless the scene says so.
- The first frame is already a good picture: the subject is visible at once. No black, no fade in, no empty start. The last frame is still moving a little: no freeze.
- We cut each clip into two pieces, 0-5 s and 5-10 s, and use them at different moments. So something must be clearly moving in BOTH halves, and each half must make sense alone.

HOW WE WORK TOGETHER
I give you the idea, the time and what must be true. You are the expert for the rest: lens, light, camera path, bodies, materials, physics. For each scene first write your own complete, detailed video prompt with everything I may have forgotten, with the timing second by second, then make the clip. If one of my words would make it worse or physically wrong, correct it and tell me in one short line.
If you can first make a still picture and then animate it, do that: make the still perfect, check it, then move it.

FORMAT
- Wide 16:9, the highest resolution you can make. No sound needed: no speech, no music.
- 2 versions of every scene with a different camera position.
- Main subject inside the middle 80 % of the frame; the bottom fifth calm, subtitles stand there. No borders.
- Work in order, 2 scenes in each message, and write the scene number with each clip. Then wait for my "next".

CAMERA
Slow and steady, like a heavy film camera: a slow push in, a slow slide, or completely still while the thing itself moves. One camera movement for each clip. No shaking, no fast zoom, no spinning, no flying through objects.

THE LOOK
A shot from an expensive historical film: real light from one clear source, natural muted colours, true textures, a little grain. Not wanted: orange sunset everywhere, glowing HDR, video-game look, plastic skin, red-blue neon.

THE TIME AND PLACE MUST BE RIGHT
{era}

NEVER IN ANY CLIP
- Readable words, numbers, signs, logos, brand names, watermarks. - The face of a real, known person; people are anonymous: from behind, from the side, silhouettes, far away, or only hands. - Dead or badly injured people, blood. - The whole real structure of this story from outside: we have true pictures of it. Show parts, edges, water, hands, rooms, landscape.

CHECK EVERY CLIP YOURSELF, FROM THE FIRST TO THE LAST SECOND, BEFORE YOU SHOW IT
1. Is it 10 seconds, one shot, moving in both halves? 2. Do things keep their shape: no melting, no object that appears, vanishes or changes into another? 3. Hands and faces stay normal in every second; a person has the same clothes from start to end. 4. Water flows down, smoke rises, heavy things move heavily, wheels turn in the right direction. 5. Nothing from the wrong time. 6. No text. 7. It shows what the line says.
If a clip fails one point, make it again. If it fails twice, make the action simpler (fewer people, less camera movement), and keep the idea.

THE SCENES ("Line" = the words the narrator says at that moment)
'''
man={'version':1,'note':'Commissioned illustrations: every scene was ordered for one line of one script. Always labelled Illustration.','films':[]}
def tidy(s): return s[0].upper()+s[1:]
def scenes(k):
    r={'#IMG':[],'#CLIP':[]};sec=''
    for l in open(k+'.txt'):
        l=l.strip()
        if l.startswith('#'): sec=l
        elif l: r[sec].append(l)
    return r
import re
def when(s):
    m=re.match(r'(\d{4}s?|Today|Night|Macro|Tabletop|Simple tabletop|Outdoors|Under water|From above|Long ago, no people|Cutaway look|Close view, no whole dam)\. (.*)',s)
    return (m[1].replace('Simple tabletop','Tabletop'),m[2]) if m else ('',s)
def head(s):
    w,x=when(s);return (('Time: ' if re.match(r'\d|Today|Night|Long',w) else 'Kind of shot: ')+w+'\n' if w else ''),x
def beats(s): a,b,c=[x.strip() for x in s.split('|')];return a,b,c
tot=[0,0]
need=json.load(open('/tmp/claude-0/s/818221782232/scratchpad/needed.json'))['films'];use=[0,0]
want=lambda N,id,i,base: N not in('JOHNSTOWN','DEEPWATER') or i>base or id in need[N]['placed']
for n,(k,N,script,about,era) in enumerate(F,1):
    r=scenes(k);e={'id':N,'script':script,'images':[],'clips':[]}
    t=IMG.format(about=about,era=era)
    for i,l in enumerate(r['#IMG'],1):
        q,s=l.split(' :: ',1);h,x=head(s);ok=want(N,f'{N}-IMG-{i:02d}',i,40);use[0]+=ok and N in need;t+=('' if not ok else '')+('' if not ok else f'\n{N}-IMG-{i:02d}\nLine: "... {q} ..."\n{h}Picture: {x}.\n');e['images'].append({'id':f'{N}-IMG-{i:02d}','line':q,'scene':s})
    open(f'{out}/{n}A-IMAGES-{N}.txt','w').write(t+f'\nEND. {t.count(chr(10)+N+"-IMG-")} scenes, 3 pictures each. The numbers have gaps on purpose: make only the scenes listed here. Start now with the first 5.\n')
    t=CLIP.format(about=about,era=era)
    for i,l in enumerate(r['#CLIP'],1):
        q,s=l.split(' :: ',1);h,x=head(s);a,b,c=beats(x);ok=want(N,f'{N}-CLIP-{i:02d}',i,30);use[1]+=ok and N in need;t+='' if not ok else f'\n{N}-CLIP-{i:02d}\nLine: "... {q} ..."\n{h}START (0-3 s): {a}.\nMIDDLE (3-7 s): {tidy(b)}.\nEND (7-10 s): {tidy(c)}.\n';e['clips'].append({'id':f'{N}-CLIP-{i:02d}','line':q,'scene':s})
    open(f'{out}/{n}B-CLIPS-{N}.txt','w').write(t+f'\nEND. {t.count(chr(10)+N+"-CLIP-")} scenes, 2 versions each, every clip 10 seconds. The numbers have gaps on purpose: make only the scenes listed here. Start now with the first 2.\n')
    man['films'].append(e);tot[0]+=len(r['#IMG']);tot[1]+=len(r['#CLIP'])
E4='''Every scene is made for FOUR times. Do one time completely, then the next. Each time has its own truth:
TIME A, 1920s-1930s USA: dark suits, fedoras, flat caps, long coats; candlestick or wall telephones, heavy black typewriters, brass gauges, black early cars, warm weak bulbs.
TIME B, 1960s USA: narrow ties, white shirts, short hair, plain hard hats; black or beige rotary telephones, metal desks, big American cars, early television, tungsten light.
TIME C, around 1980 USA: wide collars, moustaches, plain hard hats; push-button telephones, wood panelling, box-shaped cars, tube lights, paper everywhere.
TIME D, 2005-2020 USA: plain modern clothes, flat monitors, office telephones, LED and fluorescent light, modern cars without brand signs.
NEVER mix the times. Safety vests only in TIME D.'''
r=scenes('shared');about='engineering disasters and great building projects of the last hundred years in the USA. These are scenes that every such story needs, so they carry no place and no name'
sh={'id':'SHARED','script':None,'images':[],'clips':[]}
t=IMG.format(about=about,era=E4).replace('- 4 different pictures for every scene: (1) wide view with the place, (2) medium view, (3) close view, (4) an unusual but clear angle. Not four copies of one picture. For scenes marked "Macro" or "Tabletop": four different angles and lights.','- 2 different pictures for every scene in every time: one wide or medium, one close. Not two copies of one picture.').replace(' ("Line" = the words the narrator says at that moment)','')
for i,s in enumerate(r['#IMG'],1): t+=f'\nSHARED-IMG-{i:02d}\nPicture: {s}.\n';sh['images'].append({'id':f'SHARED-IMG-{i:02d}','scene':s})
open(f'{out}/6A-IMAGES-SHARED.txt','w').write(t+'\nEND. 40 scenes x 4 times x 2 pictures. Start now with TIME A, scenes 1 to 5. Write the time letter with the scene number (A-01, A-02 ...).\n')
t=CLIP.format(about=about,era=E4).replace('A narrator says the line written with the clip. ','').replace('- 2 versions of every scene with a different camera position.','- 1 clip for every scene in every time.').replace(' ("Line" = the words the narrator says at that moment)','')
for i,s in enumerate(r['#CLIP'],1):
    a,b,c=beats(s);t+=f'\nSHARED-CLIP-{i:02d}\nSTART (0-3 s): {a}.\nMIDDLE (3-7 s): {tidy(b)}.\nEND (7-10 s): {tidy(c)}.\n';sh['clips'].append({'id':f'SHARED-CLIP-{i:02d}','scene':s})
open(f'{out}/6B-CLIPS-SHARED.txt','w').write(t+'\nEND. 20 scenes x 4 times, every clip 10 seconds. Start now with TIME A, scenes 1 and 2. Write the time letter with the scene number (A-01, A-02 ...).\n')
man['films'].append(sh);json.dump(man,open(f'{out}/commissioned.json','w'),indent=1)
print(use,tot,len(r['#IMG']),len(r['#CLIP']))
