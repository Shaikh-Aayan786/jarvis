import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { isSnapshot } from '../../store/uiStore'
import {
  Color, DepthTexture, Light, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, Object3D, OrthographicCamera,
  PlaneGeometry, Scene, SRGBColorSpace, ShaderMaterial, UnsignedIntType, WebGLRenderTarget,
} from 'three'

/**
 * Light graphics mode, for computers where the processor has to draw the 3D scene.
 *
 * Most of the headquarters never moves. Everything that stands still is drawn once into a
 * picture (with its depth), and each frame only copies that picture and draws the moving
 * parts over it. The picture is redrawn when the camera moves or something still changes.
 *
 * Objects inside a group with `userData={MOVING}` count as moving.
 */
export const MOVING = { moving: true }

const STILL_LAYER = 0
const MOVING_LAYER = 1

function makeTarget() {
  const target = new WebGLRenderTarget(1, 1, {
    depthTexture: new DepthTexture(1, 1, UnsignedIntType), minFilter: LinearFilter, magFilter: LinearFilter,
  })
  // Store finished screen colours, exactly as the canvas would show them. three.js only
  // does that for targets marked like this; plain RGBA8 avoids a second conversion.
  target.texture.colorSpace = SRGBColorSpace
  target.texture.internalFormat = 'RGBA8'
  return Object.assign(target, { isXRRenderTarget: true })
}

/** Sorts objects into layers and returns a number that changes when a still object does. */
function inspect(root: Object3D): number {
  let hash = 7
  const mix = (v: number) => { hash = (hash * 31 + v) % 1e9 }
  const walk = (o: Object3D, moving: boolean) => {
    moving ||= o.userData.moving === true
    if ((o as Light).isLight) o.layers.enableAll()
    else o.layers.set(moving ? MOVING_LAYER : STILL_LAYER)
    const mesh = o as Mesh
    if (!moving && mesh.isMesh) {
      const m = mesh.material as MeshBasicMaterial
      const e = o.matrixWorld.elements
      mix(o.id); mix(o.visible ? 1 : 0); mix(m.opacity ?? 1); mix(m.color?.getHex() ?? 0)
      mix(e[0]); mix(e[5]); mix(e[10]); mix(e[12]); mix(e[13]); mix(e[14])
    }
    for (const child of o.children) walk(child, moving)
  }
  walk(root, false)
  return hash
}

export default function StillCache() {
  const cache = useMemo(() => {
    const material = new ShaderMaterial({
      uniforms: { picture: { value: null }, depth: { value: null } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D picture; uniform sampler2D depth; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(picture, at).rgb, 1.0); gl_FragDepth = texture2D(depth, at).r; }',
      toneMapped: false,
    })
    const quad = new Mesh(new PlaneGeometry(2, 2), material)
    quad.frustumCulled = false
    const scene = new Scene()
    scene.add(quad)
    return {
      material, quad, scene, camera: new OrthographicCamera(),
      sharp: makeTarget(), quick: makeTarget(),
      view: new Matrix4(), hash: 0, isSharp: false, ready: false,
    }
  }, [])

  useEffect(() => () => {
    for (const t of [cache.sharp, cache.quick]) { t.depthTexture?.dispose(); t.dispose() }
    cache.quad.geometry.dispose()
    cache.material.dispose()
  }, [cache])

  // priority 1: runs after all movement, and replaces the normal drawing
  useFrame(({ gl, scene, camera, raycaster, invalidate }) => {
    raycaster.layers.enableAll()
    const { width, height } = gl.domElement
    camera.updateMatrixWorld()
    const hash = inspect(scene)
    const view = camera.matrixWorld.elements
    const cameraMoved = cache.view.elements.some((v, i) => Math.abs(v - view[i]) > 1e-3)
    const resized = cache.sharp.width !== width || cache.sharp.height !== height
    if (resized) {
      cache.sharp.setSize(width, height)
      cache.quick.setSize(Math.ceil(width * 0.6), Math.ceil(height * 0.6))
    }

    // in motion a rougher picture is enough; a sharp one follows as soon as the camera rests
    if (!cache.ready || resized || cameraMoved || hash !== cache.hash || !cache.isSharp) {
      // snapshot mode draws once per view, so it goes straight to the sharp picture
      const target = cameraMoved && cache.ready && !isSnapshot() ? cache.quick : cache.sharp
      camera.layers.set(STILL_LAYER)
      gl.setRenderTarget(target)
      gl.render(scene, camera)
      gl.setRenderTarget(null)
      cache.material.uniforms.picture.value = target.texture
      cache.material.uniforms.depth.value = target.depthTexture
      cache.view.copy(camera.matrixWorld)
      cache.hash = hash
      cache.isSharp = target === cache.sharp
      cache.ready = true
      // when nothing else asks for frames, one more is needed to replace the rough picture
      if (!cache.isSharp) invalidate()
    }

    gl.render(cache.scene, cache.camera)

    // draw the moving parts over the picture without clearing it
    const background = scene.background as Color | null
    scene.background = null
    gl.autoClear = false
    camera.layers.set(MOVING_LAYER)
    gl.render(scene, camera)
    camera.layers.enableAll()
    gl.autoClear = true
    scene.background = background
  }, 1)
  return null
}
