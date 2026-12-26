import * as THREE from 'three';

// Build once per kit in its neutral T pose. Each colour uses one shared
// geometry, including all its panels, piping and trim.
export function tailorAnime(scene) {
  scene.updateMatrixWorld(true);
  const body = scene.getObjectByName('body');
  const bones = body.skeleton.bones;
  const skeleton = new THREE.Skeleton(bones);
  const index = Object.fromEntries(bones.map((bone, i) => [bone.name, i]));
  const sections = new Map();
  const torso = y => y < 1.02 ? 'hips' : y < 1.19 ? 'spine' : 'chest';

  // A cross section is [height, width radius, depth radius, x, z].
  function loft(slot, joint, rows, sides = 16, sleeve = 0) {
    if (!sections.has(slot)) sections.set(slot, { positions: [], joints: [], weights: [], faces: [] });
    const { positions, joints, weights, faces } = sections.get(slot);
    rows.forEach(([y, w, d, x = 0, z = 0], row) => {
      const bone = typeof joint === 'function' ? joint(y) : joint;
      let adjacent = bone;
      let blend = 0;
      if (sleeve && y < .21) {
        adjacent = 'chest';
        blend = THREE.MathUtils.smoothstep(.21 - y, 0, .115);
      } else if (sleeve && y > .38 && y < .49) {
        adjacent = (y < .435 ? 'lowerarm' : 'upperarm') + (sleeve === 1 ? 'l' : 'r');
        blend = .5 * (1 - Math.abs(y - .435) / .055);
      } else if (bone.startsWith('upperleg') && y < .51) {
        adjacent = 'lowerleg' + bone.slice(-1);
        blend = 1 - THREE.MathUtils.smoothstep(y, .395, .51);
      } else if (joint === torso && y < 1.1) {
        adjacent = bone === 'hips' ? 'spine' : 'hips';
        blend = Math.max(0, .5 - Math.abs(y - 1.02) / .16);
      }
      for (let j = 0; j < sides; j++) {
        const angle = j * 2 * Math.PI / sides;
        const u = x + w * Math.sin(angle);
        const depth = z + d * Math.cos(angle);
        const i = positions.length / 3;
        if (sleeve) positions.push(sleeve * y, 1.29 - sleeve * u, depth);
        else positions.push(u, y, depth);
        joints.push(index[bone], index[adjacent], 0, 0);
        weights.push(1 - blend, blend, 0, 0);
        if (!row) continue;
        const next = j === sides - 1 ? i + 1 - sides : i + 1;
        faces.push(i - sides, next - sides, i, i, next - sides, next);
      }
    });
  }

  function install(name, replace = true) {
    const old = scene.getObjectByName(name);
    const group = new THREE.Group();
    group.name = name;
    (old?.parent ?? body.parent).add(group);
    if (replace) old?.removeFromParent();
    else old.name = name + '_1';
    for (const [slot, { positions, joints, weights, faces }] of sections) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
      geometry.setIndex(faces);
      geometry.computeVertexNormals();
      const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ name: slot }));
      mesh.bind(skeleton, new THREE.Matrix4());
      group.add(mesh);
    }
    sections.clear();
  }

  // Remove the mitten ends in the kit's bind pose. Packed positions have
  // their own quantisation transform, so measure them after skinning.
  const geometry = body.geometry;
  const vertex = new THREE.Vector3();
  const keep = [];
  const reach = new Float32Array(geometry.attributes.position.count);
  for (let i = 0; i < reach.length; i++) {
    body.getVertexPosition(i, vertex);
    reach[i] = Math.abs(vertex.x);
  }
  const indices = geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (Math.max(reach[a], reach[b], reach[c]) <= .708) keep.push(a, b, c);
  }
  geometry.setIndex(keep);

  for (const sign of [-1, 1]) {
    const side = sign === 1 ? 'l' : 'r';
    const hand = 'hand' + side;
    const palm = x => (x < .706 ? 'wrist' : 'hand') + side;
    loft('skin', palm, [
      [.652,.024,.024], [.689,.028,.024], [.71,.024,.029],
      [.74,.022,.039], [.763,.018,.039], [.773,.012,.032], [.779,0,0],
    ], 12, sign);
    // Separate knuckles and curl each fingertip in towards the palm.
    for (const [offset, length, radius] of [
      [-.029,.046,.008], [-.01,.061,.009], [.009,.068,.009], [.028,.059,.009],
    ]) {
      const finger = [];
      for (const [t, width, curl] of [[0,1,0],[.37,1,.004],[.7,.87,.012],[.94,.75,.021],[1,0,.025]]) {
        finger.push([.751 + length*t, radius*width, radius*width, -sign*curl, offset*(1+.12*t)]);
      }
      loft('skin', hand, finger, 7, sign);
    }
    loft('skin', hand, [[.71,.014,.015,0,.018],[.73,.015,.015,-sign*.01,.034],
      [.751,.013,.012,-sign*.022,.044],[.767,.01,.01,-sign*.03,.048],
      [.773,0,0,-sign*.033,.048]], 8, sign);
  }
  install('body', false);

  // A continuous ribbed waistband covers the joint even when the hips turn.
  for (const name of ['bottom_joggers', 'bottom_shorts', 'bottom_skirt']) {
    loft('bottom', 'hips', [[.815,.151,.112],[.86,.18,.13],[.94,.164,.121],[1.005,.148,.108],[1.01,0,0]]);
    loft('ink', 'hips', [[.918,.171,.126],[.925,.173,.128],[.963,.163,.122],[.968,.157,.119]]);
    loft('metal', 'hips', [[.929,.031,.007,0,.127],[.953,.031,.007,0,.124]], 8);
    if (name === 'bottom_joggers') {
      loft('bottom', 'hips', [[.737,.102,.071],[.775,.166,.109],[.832,.18,.126],[.887,.175,.125]]);
      for (const sign of [-1,1]) {
        const leg = sign === 1 ? 'upperlegl' : 'upperlegr';
        // Keep each leg on its own chain through the knee bend.
        const knee = sign * .078;
        const thigh = sign * .085;
        loft('bottom', leg, [
          [.101,.045,.046,knee,-.01], [.162,.053,.054,knee,-.008],
          [.179,.062,.063,knee,-.008], [.195,.058,.06,knee,-.006],
          [.32,.071,.074,knee], [.395,.067,.072,knee,.008],
          [.432,.069,.073,knee,.012], [.46,.074,.08,knee,.013],
          [.49,.07,.076,knee,.012], [.53,.076,.082,knee,.011],
          [.65,.085,.095,thigh,.006], [.77,.09,.105,thigh],
          [.833,.089,.101,thigh], [.868,.073,.083,thigh],
        ], 16);
        loft('ink', leg, [[.113,.053,.054,knee,-.01],[.166,.056,.056,knee,-.007]], 12);
        const centre = sign * .125;
        loft('bottom', leg, [[.566,0,0,centre,.041],[.578,.06,.046,centre,.041],
          [.698,.063,.05,centre,.041],[.712,0,0,centre,.041]], 8);
        loft('ink', leg, [[.67,.064,.053,centre,.043],[.702,.065,.055,centre,.043]], 8);
        loft('trim', leg, [[.678,.016,.005,centre,.097],[.687,.016,.005,centre,.098]], 6);
      }
    }
    install(name, name === 'bottom_joggers');
  }

  for (const name of ['top_jacket', 'top_hoodie', 'top_coat', 'top_vest', 'top_knit']) {
    const jacket = name !== 'top_hoodie';
    const knit = name === 'top_knit';
    if (name === 'top_coat') {
      loft('top', 'hips', [[.575,.288,.222,0,-.024],[.72,.222,.18,0,-.02],[.89,.196,.152],[1,.164,.126]],24);
      loft('trim', 'hips', [[.584,.29,.224,0,-.024],[.6,.285,.222,0,-.024]],24);
    }
    const hem = jacket ? .961 : .891;
    loft('top', torso, [[hem-.012,0,0],[hem,.169,.132],[hem+.04,.181,.14],
      [1.09,.161,.13],[1.185,.197,.149],[1.275,.195,.136],[1.315,.166,.119],[1.34,.132,.102],[1.36,.09,.087],[1.365,0,0]], 24);
    loft('ink', torso, [[hem-.012,.165,.124],[hem,.175,.135],[hem+.033,.182,.142]]);
    loft('trim', torso, [[hem+.024,.182,.143],[hem+.032,.183,.144]]);
    loft('top', 'chest', [[1.29,.164,.133],[1.345,.151,.14],[1.396,.134,.124],[1.401,.085,.085],[1.37,.07,.074]]);
    loft('trim', 'chest', [[1.382,.14,.131],[1.39,.139,.13]]);
    if (knit) {
      loft('trim',torso,[[1.13,.18,.144],[1.18,.201,.154],[1.20,.20,.152]],24);
    } else if (jacket) {
      loft('ink','chest',[[1.16,0,0,0,.148],[1.3,.083,.028,0,.128],[1.38,.067,.02,0,.12]]);
      for (const sign of [-1,1]) {
        loft('trim','chest',[[1.165,0,0,0,.15],[1.27,.015,.01,sign*.06,.149],
          [1.31,.034,.013,sign*.082,.137],[1.385,0,0,sign*.109,.095]],8);
        for (const y of [1.118,1.164,1.21])
          loft('metal',torso,[[y-.009,0,0,sign*.058,.143],[y,.009,.009,sign*.058,.144],[y+.009,0,0,sign*.058,.143]],8);
      }
      for (const sign of [-1, 1]) {
        loft('ink', torso, [[1.008,.006,.006,sign*.066,.133],
          [1.018,.012,.006,sign*.072,.132],[1.079,.011,.006,sign*.124,.091],
          [1.087,.003,.003,sign*.129,.084]], 8);
      }
      loft('metal', 'chest', [[1.296,.012,.007,0,.15],[1.337,.009,.007,0,.15]], 8);
      loft('metal', torso, [[hem,.005,.006,0,.136],[1.09,.005,.006,0,.136],[1.19,.005,.006,0,.154],
        [1.28,.005,.006,0,.142],[1.35,.005,.006,0,.145],[1.39,.005,.006,0,.13]], 6);
    } else {
      loft('ink', torso, [[.956,.126,.026,0,.109],[.98,.131,.035,0,.108],[1.09,.084,.025,0,.119],[1.094,0,0,0,.122]]);
    }
    for (const sign of [-1,1]) {
      const side = sign === 1 ? 'l' : 'r';
      const arm = x => (x < .435 ? 'upperarm' : 'lowerarm') + side;
      if (name === 'top_vest') {
        loft('ink',arm,[[.084,0,0],[.115,.076,.088],[.158,.094,.097],[.217,.086,.09],[.229,.065,.072],[.231,0,0]],16,sign);
        loft('trim',arm,[[.203,.087,.091],[.216,.087,.092]],16,sign);
        continue;
      }
      loft('top', arm, [[.095,0,0],[.128,.058,.072],[.154,.077,.084],
        [.181,.084,.089],[.218,.084,.088],[.245,.081,.086],
        [.383,.07,.074],[.407,.077,.075],[.434,.068,.07],[.462,.074,.076],
        [.49,.068,.071],[.602,.061,.066],[.624,.065,.068],[.65,.051,.054],[.66,0,0]], 14, sign);
      loft('ink', arm, [[.636,.055,.056],[.65,.055,.055],[.687,.045,.047],[.689,0,0]], 14, sign);
      for (const x of [.255,.284,.647]) {
        const radius = x > .6 ? .056 : .082 - (x-.255)*.085;
        loft('trim', arm, [[x,radius,radius+.003],[x+.014,radius-.001,radius+.002]], 14, sign);
      }
      if (!jacket) loft('trim', 'chest', [[1.14,.006,.006,sign*.066,.153],[1.265,.006,.006,sign*.05,.144],[1.36,.007,.007,sign*.052,.137]], 6);
      if (sign === 1) {
        for (const x of [.075, .094, .113]) {
          const z = .156 * Math.sqrt(1 - (x / .197) ** 2);
          loft('trim', 'chest', [[1.213,.007,.005,x,z],[1.241,.007,.005,x+.012,z-.008]], 6);
        }
      }
    }
    install(name);
  }

  // A swept fringe, long side locks and a layered back with tapered tips.
  loft('hair', 'head', [[1.55,.15,.149,0,-.006],[1.62,.154,.154,0,.002],
    [1.684,.122,.127,0,.002],[1.721,.074,.081],[1.733,0,0]], 24);
  for (let j = -5; j <= 5; j++) {
    const a = j * .265;
    const x = Math.sin(a), z = -Math.cos(a);
    const tip = 1.08 + .105 * Math.abs(x) + .054 * Math.sin(j * 4.7);
    const strands = [];
    for (let step = 0; step <= 9; step++) {
      const t = step / 9;
      const sweep = Math.sin(t * Math.PI * 2 + a) * .037 * (1 - t);
      const width = .049 * Math.sin(t * Math.PI) ** .63;
      strands.push([tip + (1.69 - tip)*t, width, width,
        x * (.217 - .124*t) + sweep, z * (.192 - .095*t) - .037*(1-t)]);
    }
    loft('hair', 'head', strands, 8);
  }
  for (const sign of [-1,1]) {
    loft('hair', 'head', [[1.31,0,0,sign*.154,.113],[1.404,.021,.018,sign*.131,.105],
      [1.566,.032,.042,sign*.128,.082],[1.654,.036,.034,sign*.106,.072],[1.702,0,0,sign*.055,.044]], 9);
  }
  // Sweep the bangs away from the eyes. The root of each lock sits
  // inside the crown so the parting stays closed from above.
  for (const [root, end, tip, width] of [
    [-.04,-.14,1.465,.031], [-.033,-.115,1.527,.029],
    [-.032,-.071,1.598,.032], [-.025,.014,1.58,.034],
    [-.01,.05,1.604,.028], [.006,.099,1.571,.036],
    [.04,.138,1.48,.032],
  ]) {
    const rows = [];
    for (let j = 0; j <= 9; j++) {
      const t = j / 9;
      const x = end + (root - end) * t ** 1.65;
      const y = tip + (1.726 - tip) * t;
      const z = .012 + Math.sqrt(Math.max(.002, .165 ** 2 - (y - 1.557) ** 2 - x ** 2));
      const radius = width * Math.sin(Math.PI * t) ** .68;
      rows.push([y, radius, radius * .52, x, z]);
    }
    loft('hair', 'head', rows, 8);
  }
  for (const sign of [-1, 1]) {
    loft('hair', 'head', [[1.336,0,0,.171*sign,.073],[1.442,.012,.016,.162*sign,.077],
      [1.551,.013,.012,.153*sign,.063],[1.623,0,0,.119*sign,.066]], 7);
  }
  // A second, offset layer frames the cheeks and breaks up the silhouette.
  for (const sign of [-1, 1]) {
    for (const shift of [0, .025]) {
      loft('hair', 'head', [
        [1.19 + shift*3, 0, 0, sign*(.225 + shift), -.054],
        [1.26 + shift*3, .015, .021, sign*(.195 + shift), -.073],
        [1.39, .027, .035, sign*(.146 + shift), -.038],
        [1.51, .029, .04, sign*(.14 + shift), -.009],
        [1.61, .027, .032, sign*.135, .013],
        [1.695, 0, 0, sign*.073, .012],
      ], 9);
    }
  }
  for (const sign of [-1,1]) {
    loft('hair', 'head', [
      [1.325,0,0,.145*sign,.025], [1.447,.02,.048,.138*sign,.026],
      [1.54,.028,.062,.13*sign,.033], [1.62,.026,.06,.126*sign,.028],
      [1.686,.024,.041,.090*sign,.022], [1.719,0,0,.04*sign,.012],
    ], 10);
  }
  install('hair_long');
  // Tuck the hair under both hat rims instead of exposing the temples.
  for (const sign of [-1, 1]) {
    loft('hair', 'head', [[1.36,0,0,.136*sign,.114],[1.47,.017,.023,.138*sign,.094],
      [1.563,.027,.045,.127*sign,.069],[1.606,.023,.049,.119*sign,.068],
      [1.64,.012,.032,.092*sign,.055]], 9);
  }
  install('hair_long_hat', false);

  // High tops with a separate outsole, padded ankle and three lace bars.
  for (const sign of [-1, 1]) {
    const ankle = sign * .073;
    const foot = sign === 1 ? 'footl' : 'footr';
    loft('sole', foot, [[.003,0,0,ankle,.045],[.005,.065,.126,ankle,.045],
      [.031,.065,.126,ankle,.045],[.038,.06,.12,ankle,.045]], 16);
    loft('shoe', foot, [[.029,.064,.124,ankle,.045],[.052,.062,.121,ankle,.045],
      [.073,.058,.095,ankle,.024],[.112,.055,.064,ankle,-.004],
      [.147,.056,.061,ankle,-.008],[.152,.035,.042,ankle,-.008]], 16);
    loft('ink', foot, [[.113,.057,.065,ankle,-.004],[.127,.057,.065,ankle,-.004]], 16);
    for (let j = 0; j < 3; j++) {
      const y = .062 + .014*j;
      const z = .135 - .023*j;
      loft('sole', foot, [[y,.034,.007,ankle,z],[y+.007,.034,.007,ankle,z-.006]], 8);
    }
  }
  install('shoes');

  loft('skin','hips',[[.734,0,0],[.761,.124,.082],[.822,.164,.115],[.89,.154,.106],[1,.13,.094],[1.01,0,0]],24);
  install('bottom_bare');
  for (const style of ['flare','wide']) {
    loft('bottom','hips',[[.736,.117,.091],[.8,.178,.126],[.91,.174,.123],[.979,.15,.114],[.986,0,0]]);
    loft('ink','hips',[[.918,.177,.129],[.96,.166,.122]]);
    if (style==='flare') {
      loft('bottom','hips',[[.577,.286,.233],[.685,.249,.202],[.867,.185,.139],[.94,.163,.125]],24);
      loft('trim','hips',[[.59,.285,.234],[.607,.279,.227]],24);
    } else for (const sign of [-1,1]) {
      const leg='upperleg'+(sign>0?'l':'r'), x=sign*.088;
      loft('bottom',leg,[[.083,.091,.098,x],[.15,.104,.112,x],[.36,.104,.112,x],[.395,.098,.106,x],[.45,.087,.093,x,.01],
        [.51,.088,.096,x],[.77,.096,.114,x],[.874,.087,.104,x]]);
      loft('trim',leg,[[.113,.096,.102,x],[.13,.098,.104,x]]);
    }
    install('bottom_'+style);
  }
  for (const style of ['bare','boots','low']) {
    for (const sign of [-1,1]) {
      const side=sign>0?'l':'r',foot='foot'+side,x=sign*.073;
      const bare=style==='bare';
      loft(bare?'skin':'shoe',foot,[[.004,0,0,x,.044],[.012,.056,.115,x,.044],[.049,.056,.113,x,.043],
        [.076,.049,.083,x,.018],[.112,.045,.051,x,-.008],[.126,0,0,x,-.008]]);
      if (!bare) loft('sole',foot,[[.003,.06,.12,x,.044],[.029,.06,.12,x,.044]]);
      if (style==='boots') {
        loft('shoe','lowerleg'+side,[[.07,.064,.077,x],[.17,.063,.073,x],[.33,.084,.089,x],[.36,.082,.088,x],[.366,0,0,x]]);
        loft('trim','lowerleg'+side,[[.326,.085,.09,x],[.348,.085,.091,x]]);
      }
    }
    install('shoes_'+style);
  }
  for (const style of ['twins','wolf','cascade','luna']) {
    for (const sign of [-1,1]) {
      if (style==='luna') {
        loft('hair','head',[[1.592,0,0,sign*.12],[1.65,.071,.074,sign*.142],[1.703,.066,.069,sign*.147],[1.745,0,0,sign*.15]]);
        loft('trim','head',[[1.634,.07,.072,sign*.141],[1.644,.075,.077,sign*.141]]);
      } else for (let j=0;j<7;j++) {
        const rows=[],a=j*.89,tail=style==='twins',short=style==='wolf';
        const tip=(short?1.26:tail?1.03:.93)+.095*Math.cos(a*2);
        for(let i=0;i<=14;i++){
          const t=i/14,w=.042*Math.sin(Math.PI*t)**.7;
          const x=tail?.137+.085*Math.sin(3.9*t)+.075*(1-t):.105+.073*(1-t);
          rows.push([tip+(1.65-tip)*t,w,w,sign*(x+.042*Math.cos(a)+.026*Math.sin(7*t+a)),
            -.08+.046*Math.sin(a)-.078*(1-t)+.03*Math.cos(8*t+a)]);
        }
        loft('hair','head',rows,8);
      }
    }
    install('hair_'+style);
  }
  for(const sign of [-1,1]){
    loft('hat','head',[[1.637,.063,.044,sign*.116],[1.694,.047,.036,sign*.131],[1.782,0,0,sign*.146]],6);
    loft('trim','head',[[1.67,.03,.01,sign*.126,.036],[1.754,0,0,sign*.146,.013]],6);
  }
  install('hat_ears');
  loft('hat','head',[[1.785,.167,.167],[1.79,.182,.182],[1.8,.176,.176],[1.791,.165,.165],[1.785,.167,.167]],36);
  install('hat_halo');
  for(const sign of [-1,1]){
    loft('metal','head',[[1.365,0,0,sign*.151,.067],[1.408,.014,.014,sign*.15,.067],[1.469,.005,.005,sign*.142,.056]],6);
  }
  install('acc_drops');
  for(const y of [1.55,1.582])loft('metal','head',[[y,.006,.006,.148,.097],[y+.035,.007,.007,.089,.156]],6);
  install('acc_pins');
}
