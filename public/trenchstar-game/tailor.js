import * as THREE from 'three';

// Build once per kit in its neutral T pose. Each colour uses one shared
// geometry, including all its panels, piping and trim.
export function tailorAnime(scene) {
  scene.updateMatrixWorld(true);
  const bones = scene.getObjectByName('body').skeleton.bones;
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
      if (sleeve && y > .38 && y < .49) {
        adjacent = (y < .435 ? 'lowerarm' : 'upperarm') + (sleeve === 1 ? 'l' : 'r');
        blend = .5 * (1 - Math.abs(y - .435) / .055);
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
    old.parent.add(group);
    if (replace) old.removeFromParent();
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

  // A continuous ribbed waistband covers the joint even when the hips turn.
  for (const name of ['bottom_joggers', 'bottom_shorts', 'bottom_skirt']) {
    loft('bottom', 'hips', [[.815,.151,.112],[.86,.18,.13],[.94,.164,.121],[1.005,.148,.108],[1.01,0,0]]);
    loft('ink', 'hips', [[.918,.171,.126],[.925,.173,.128],[.963,.163,.122],[.968,.157,.119]]);
    loft('metal', 'hips', [[.929,.031,.007,0,.127],[.953,.031,.007,0,.124]], 8);
    if (name === 'bottom_joggers') {
      loft('bottom', 'hips', [[.737,.102,.071],[.775,.166,.109],[.832,.18,.126],[.887,.175,.125]]);
      for (const sign of [-1,1]) {
        const leg = sign === 1 ? 'upperlegl' : 'upperlegr';
        const centre = sign * .125;
        loft('bottom', leg, [[.566,0,0,centre,.041],[.578,.06,.046,centre,.041],
          [.698,.063,.05,centre,.041],[.712,0,0,centre,.041]], 8);
        loft('ink', leg, [[.67,.064,.053,centre,.043],[.702,.065,.055,centre,.043]], 8);
        loft('trim', leg, [[.678,.016,.005,centre,.097],[.687,.016,.005,centre,.098]], 6);
      }
    }
    install(name, false);
  }

  for (const name of ['top_jacket', 'top_hoodie']) {
    const jacket = name === 'top_jacket';
    const hem = jacket ? .961 : .891;
    loft('top', torso, [[hem-.012,0,0],[hem,.169,.132],[hem+.04,.181,.14],
      [1.09,.161,.13],[1.185,.197,.149],[1.275,.209,.138],[1.326,.163,.114],[1.36,.09,.087],[1.365,0,0]], 24);
    loft('ink', torso, [[hem-.012,.165,.124],[hem,.175,.135],[hem+.033,.182,.142]]);
    loft('trim', torso, [[hem+.024,.182,.143],[hem+.032,.183,.144]]);
    loft('top', 'chest', [[1.29,.164,.133],[1.345,.151,.14],[1.396,.134,.124],[1.401,.085,.085],[1.37,.07,.074]]);
    loft('trim', 'chest', [[1.382,.14,.131],[1.39,.139,.13]]);
    if (jacket) {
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
      loft('top', arm, [[.106,0,0],[.145,.076,.084],[.202,.092,.097],[.245,.087,.09],
        [.383,.07,.074],[.407,.077,.075],[.434,.068,.07],[.462,.074,.076],
        [.49,.068,.071],[.602,.061,.066],[.624,.065,.068],[.65,.051,.054],[.66,0,0]], 14, sign);
      loft('ink', arm, [[.636,.055,.056],[.65,.055,.055],[.687,.045,.047],[.689,0,0]], 14, sign);
      for (const x of [.255,.284,.647]) {
        const radius = x > .6 ? .056 : .089 - (x-.255)*.12;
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
    const tip = 1.12 + .13 * Math.abs(x) + .035 * Math.sin(j * 7);
    loft('hair', 'head', [[tip,0,0,x*.23,z*.183],[tip+.098,.037,.037,x*.193,z*.179],
      [1.457,.045,.05,x*.15,z*.142],[1.58,.043,.042,x*.127,z*.125],[1.685,.021,.029,x*.086,z*.085]], 8);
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
}
