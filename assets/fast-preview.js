// Use the same simulated points and colour presets as the studio pipeline.
// Interactive frames use vertex lighting and the original sampled knots. A
// stationary frame restores cubic interpolation, shadow maps and volumetric AO.
export const previewShader = `
struct DraftOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) rgb: vec3<f32>,
};

@vertex
fn vs_draft(@builtin(vertex_index) id: u32, @builtin(instance_index) copy: u32) -> DraftOut {
  var out: DraftOut;
  let index = id >> 3u;
  let base = copy * u32(u.frontDir.w + 0.5);
  let pt = evalPts[base + index];
  if (pt.w <= 0.0) {
    out.clip = vec4<f32>(0.0, 0.0, 2.0, 1.0);
    return out;
  }
  let sample = shadePts[index];
  let code = sample.aux.w;
  let before = select(index-1u, index, code == 0.0);
  let after = select(index+1u, index, code < 0.0);
  let axis = evalPts[base + after].xyz - evalPts[base + before].xyz;
  let tangent = normalize(axis + vec3<f32>(0.0, 0.0, 1e-8));
  let toEye = u.cameraPos.xyz - pt.xyz;
  let side = select(-1.0, 1.0, (id & 1u) == 1u);
  let right = normalize(cross(tangent, toEye) + vec3<f32>(1e-8, 0.0, 0.0));
  let width = max(pt.w * 1.06, min(pt.w * 3.8, 1.16 * length(toEye) / max(u.cameraPos.w * u.tipColor.w, 1.0)));
  out.clip = u.viewProj * vec4<f32>(pt.xyz + right * (side * width), 1.0);
  var input: VsOut;
  input.sourceColor = sample.colorAo.xyz;
  input.attrs = vec4<f32>(sample.aux.x, sample.colorAo.a, sample.aux.yz);
  input.strandInfo = vec4<f32>(side, 1.0, fract(f32(copy) * 0.618 + sample.surfNormalFly.w), abs(code));
  let color = evalBaseAlbedo(input);
  let normal = normalize(sample.surfNormalFly.xyz + vec3<f32>(1e-6));
  let diffuse = clamp(0.54 + 0.46 * dot(normal, u.lightDir.xyz), 0.0, 1.0);
  let halfDir = normalize(u.lightDir.xyz + normalize(toEye));
  let tightness = max(0.0, 1.0 - abs(dot(halfDir, tangent)) * 2.8);
  let shine = tightness * tightness * (1.0 - u.fillLightDir.w) * 0.18;
  let ao = mix(1.0, 0.38 + 0.62 * clamp(sample.colorAo.w, 0.0, 1.0), u.rootColor.w);
  let light = clamp(0.84 + 0.48 * diffuse - (1.0 - diffuse) * u.rimLightDir.w * 0.44, 0.25, 1.5);
  out.rgb = sqrt(clamp((color * light + vec3<f32>(shine)) * ao, vec3<f32>(0.0), vec3<f32>(1.0)));
  return out;
}

@fragment
fn fs_draft(in: DraftOut) -> @location(0) vec4<f32> {
  return vec4<f32>(in.rgb, 1.0);
}
`

export function interactivePipeline(device, module, group, format) {
  return device.createRenderPipeline({
    layout:device.createPipelineLayout({bindGroupLayouts:[group]}),
    vertex:{module, entryPoint:'vs_draft'},
    fragment:{module, entryPoint:'fs_draft', targets:[{format}]},
    primitive:{topology:'triangle-strip', stripIndexFormat:'uint32', cullMode:'none'},
    depthStencil:{format:'depth24plus', depthWriteEnabled:true, depthCompare:'less'},
    multisample:{count:4}
  })
}

// A slow GPU must not build a queue of views with obsolete slider values.
export function paintDraft(view, now, adjusting) {
  if (view.draftBusy) { view.draftRequested = true; return false }
  view.activeUntil = now
  view.stepCameraSmoothing(now)
  if (view.pendingFinish) {
    view.dispatchFinishCompute(view.pendingFinish === 2)
    view.pendingFinish = 0
  }
  const fast = adjusting || view.activeUntil > now || (view.xpbdParams.enabled &&
    (view.settleTime > 0 || view.xpbdParams.wind > 0.005))
  view.renderSceneAtCurrentCamera(now, false, undefined, fast)
  if (fast) view.activeUntil = Math.max(view.activeUntil, now + 100)
  view.draftBusy = true
  const ready = () => {
    view.draftBusy = false
    if (view.draftRequested) {
      view.draftRequested = false
      view.markActive(0)
    }
  }
  view.device.queue.onSubmittedWorkDone().then(ready,ready)
  return true
}
