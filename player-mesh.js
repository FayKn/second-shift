// Two bone influences per vertex, plus sparse eyelid displacements.
// The underlying meshes, weights and poses all come from players.blend.
function playerBytes(encoded) {
  const raw = atob(encoded)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

function playerGeometry({ count, mesh, skin, blink }) {
  const bytes = playerBytes(mesh)
  const data = new DataView(bytes.buffer)
  const binding = playerBytes(skin)
  const positions = new Float32Array(count * 3)
  const normals = new Int8Array(count * 3)
  const colors = new Uint8Array(count * 3)
  const joints = new Uint8Array(count * 4)
  const weights = new Uint8Array(count * 4)
  for (let i = 0; i < count; i++) {
    const p = i * 12,
      i3 = i * 3,
      i4 = i * 4
    positions[i3] = data.getInt16(p, true) * 0.0001
    positions[i3 + 1] = data.getInt16(p + 2, true) * 0.0001
    positions[i3 + 2] = data.getInt16(p + 4, true) * 0.0001
    normals[i3] = data.getInt8(p + 6)
    normals[i3 + 1] = data.getInt8(p + 7)
    normals[i3 + 2] = data.getInt8(p + 8)
    colors[i3] = bytes[p + 9]
    colors[i3 + 1] = bytes[p + 10]
    colors[i3 + 2] = bytes[p + 11]
    const b3 = i * 3
    joints[i4] = binding[b3]
    joints[i4 + 1] = binding[b3 + 1]
    weights[i4] = 255 - binding[b3 + 2]
    weights[i4 + 1] = binding[b3 + 2]
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
  geo.setAttribute('color', new T.BufferAttribute(colors, 3, true))
  geo.setAttribute('skinIndex', new T.BufferAttribute(joints, 4))
  geo.setAttribute('skinWeight', new T.BufferAttribute(weights, 4, true))
  if (blink) {
    const closed = new Float32Array(count * 3)
    const lids = new DataView(playerBytes(blink).buffer)
    for (let p = 0; p < lids.byteLength; p += 8) {
      const offset = lids.getUint16(p, true) * 3
      closed[offset] = lids.getInt16(p + 2, true) * 0.0001
      closed[offset + 1] = lids.getInt16(p + 4, true) * 0.0001
      closed[offset + 2] = lids.getInt16(p + 6, true) * 0.0001
    }
    geo.morphAttributes.position = [new T.BufferAttribute(closed, 3)]
    geo.morphTargetsRelative = true
  }
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer, count * 12), 1))
  return geo
}

function playerClip(name, duration, channels) {
  const tracks = Object.entries(channels).map(([channel, values]) => {
    const rotation = channel.endsWith('.quaternion')
    const count = values.length / (rotation ? 4 : 3)
    const times = new Float32Array(count)
    const step = duration / (count - 1)
    for (let i = 0; i < count; i++) times[i] = step * i
    return rotation
      ? new T.QuaternionKeyframeTrack(channel, times, values)
      : new T.VectorKeyframeTrack(channel, times, values)
  })
  return new T.AnimationClip(name, duration, tracks)
}

let _sharedPlayerMat
function getPlayerMaterial() {
  if (_sharedPlayerMat) return _sharedPlayerMat
  // Keep the painted palette consistent across arenas. A soft two-step
  // key and a cool edge light follow the stage camera as the player turns.
  _sharedPlayerMat = new T.ShaderMaterial({
    vertexColors: true,
    vertexShader: `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      varying vec3 pigment;
      varying vec3 surface;
      varying vec3 view;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vec4 p = modelViewMatrix * vec4(transformed, 1.);
        pigment = mix(color / 12.92, pow((color + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), color));
        surface = normalMatrix * objectNormal;
        view = -p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec3 pigment;
      varying vec3 surface;
      varying vec3 view;
      void main() {
        vec3 n = normalize(surface);
        float light = dot(n, normalize(vec3(-.48, .68, .68)));
        float facing = max(0., dot(n, normalize(view)));
        vec3 shade = mix(vec3(.57, .51, .67), vec3(.96, .95, .99), smoothstep(.02, .26, light));
        shade += .13 * smoothstep(.64, .88, light);
        float rim = (1. - smoothstep(.12, .48, facing)) * smoothstep(.1, .9, n.y + n.x);
        vec3 lit = pigment * shade + rim * vec3(.14, .21, .29);
        lit *= .58 + .42 * smoothstep(.015, .18, facing);
        gl_FragColor = vec4(lit, 1.);
        #include <colorspace_fragment>
      }
    `,
  })
  return _sharedPlayerMat
}

function playerMesh(id) {
  const data = playerModels[id]
  const geo = playerGeometry(data)
  const material = getPlayerMaterial()
  const mesh = new T.SkinnedMesh(geo, material)
  mesh.name = id
  const root = new T.Group()
  const bones = []
  for (const [name, parent, position, rotation] of data.bones) {
    const bone = new T.Bone()
    bone.name = name
    bone.position.fromArray(position)
    bone.quaternion.fromArray(rotation).normalize()
    const parentBone = parent < 0 ? root : bones[parent]
    parentBone.add(bone)
    bones.push(bone)
  }
  // Keep the skeleton in model space so the projected shadow can reuse
  // its joint matrices without inheriting the stage's world transform.
  root.updateMatrixWorld()
  mesh.bindMode = T.DetachedBindMode
  mesh.bind(new T.Skeleton(bones), new T.Matrix4())
  mesh.frustumCulled = false
  const mixer = new T.AnimationMixer(root)
  const idle = mixer.clipAction(playerClip('Idle', data.seconds, data.idle)).play()
  const beat = mixer.clipAction(playerClip('Beat', 4, data.beat)).play()
  let previous,
    strength = 0
  mesh.animate = (t, timing) => {
    // Clip time for Beat is measured in beats. Always sample the audio
    // playhead, even after a seek, a tempo change, or a dropped frame.
    const target = timing ? 0.86 + 0.12 * (timing.bassLevel ?? 0) : 0
    strength =
      previous === undefined
        ? target
        : T.MathUtils.damp(strength, target, timing ? 13 : 9, Math.max(0, t - previous))
    previous = t
    idle.time = t % data.seconds
    if (timing) beat.time = T.MathUtils.euclideanModulo(timing.phase, 4)
    idle.setEffectiveWeight(1 - strength)
    beat.setEffectiveWeight(strength)
    mixer.update(0)
    root.updateMatrixWorld()
    // Blinks are keyed in seconds and stay independent of music speed.
    const f = (idle.time / data.seconds) * (data.eyelids.length - 1)
    const frame = Math.floor(f)
    mesh.morphTargetInfluences[0] = T.MathUtils.lerp(
      data.eyelids[frame],
      data.eyelids[frame + 1],
      f - frame,
    )
  }
  mesh.dispose = () => {
    mesh.skeleton.dispose()
    geo.dispose()
    if (mesh.material && mesh.material !== _sharedPlayerMat) mesh.material.dispose()
  }
  return mesh
}

const _handTmpAxis = new T.Vector3()
const _handTmpQuat = new T.Quaternion()
const _handWorldQuat = new T.Quaternion()

function playerHandMesh(characterId, weaponModel) {
  if (typeof playerHands === 'undefined') return null
  const data = playerHands[characterId]?.[weaponModel]
  if (!data) return null
  const geo = playerGeometry(data)
  const material = getPlayerMaterial()
  const mesh = new T.SkinnedMesh(geo, material)
  mesh.name = characterId + '_' + weaponModel
  const root = new T.Group()
  const bones = []
  for (const [name, parent, position, rotation] of data.bones) {
    const bone = new T.Bone()
    bone.name = name
    bone.position.fromArray(position)
    bone.quaternion.fromArray(rotation).normalize()
    bone.userData.restPos = bone.position.clone()
    bone.userData.restQuat = bone.quaternion.clone()
    const parentBone = parent < 0 ? root : bones[parent]
    parentBone.add(bone)
    bones.push(bone)
  }
  root.updateMatrixWorld(true)
  mesh.bindMode = T.DetachedBindMode
  mesh.bind(new T.Skeleton(bones), new T.Matrix4())
  mesh.frustumCulled = false

  const armR = mesh.skeleton.getBoneByName('Arm_R')
  const armL = mesh.skeleton.getBoneByName('Arm_L')
  const triggerR = mesh.skeleton.getBoneByName('Trigger_R')

  // Precompute bone-local rotation axes from exact weapon-space directions.
  const localAxis = (bone, wx, wy, wz) => {
    if (!bone) return null
    bone.getWorldQuaternion(_handWorldQuat).invert()
    return new T.Vector3(wx, wy, wz).normalize().applyQuaternion(_handWorldQuat)
  }
  const triggerAxis = localAxis(triggerR, 0, 1, 0)
  const recoilAxisR = localAxis(armR, 1, 0, 0)
  const recoilAxisL = localAxis(armL, 1, 0, 0)

  mesh.pose = ({ trigger = 0, recoil = 0, beat = 0, guitar = false } = {}) => {
    if (armR) {
      armR.position.copy(armR.userData.restPos)
      armR.quaternion.copy(armR.userData.restQuat)
      const kickR = (guitar ? 0.045 : 0.032) * recoil + 0.012 * beat
      if (kickR && recoilAxisR) {
        _handTmpQuat.setFromAxisAngle(recoilAxisR, kickR)
        armR.quaternion.multiply(_handTmpQuat)
      }
    }
    if (armL) {
      armL.position.copy(armL.userData.restPos)
      armL.quaternion.copy(armL.userData.restQuat)
      const kickL = (guitar ? -0.04 : 0.025) * recoil - 0.01 * beat
      if (kickL && recoilAxisL) {
        _handTmpQuat.setFromAxisAngle(recoilAxisL, kickL)
        armL.quaternion.multiply(_handTmpQuat)
      }
    }
    if (triggerR && triggerAxis) {
      triggerR.quaternion.copy(triggerR.userData.restQuat)
      if (trigger > 1e-4) {
        const angle = (guitar ? 0.16 : 0.34) * trigger
        _handTmpQuat.setFromAxisAngle(_handTmpAxis.copy(triggerAxis), angle)
        triggerR.quaternion.multiply(_handTmpQuat)
      }
    }
    root.updateMatrixWorld(true)
  }

  mesh.dispose = () => {
    mesh.skeleton.dispose()
    geo.dispose()
    if (mesh.material && mesh.material !== _sharedPlayerMat) mesh.material.dispose()
  }
  return mesh
}
