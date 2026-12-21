// A low-poly display mesh derived from each original. Never pass this to a final solve.
// Layout after gzip: u32 counts, bounds, 3 x u16 position, 3 x u8 normal, 3 x u8
// sRGB (each component contiguous), then a Meshoptimizer triangle index stream.
export async function decodeDisplay(bytes, decoder, id) {
  const stream = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))
  const [data] = await Promise.all([new Response(stream).arrayBuffer(),decoder.ready])
  const [v,n] = new Uint32Array(data,0,2)
  if (!v || v>100000 || !n || n%3 || n>320000 || data.byteLength<=32+12*v) throw Error('模型数据无效')
  const [a,b,c,x,y,z] = new Float32Array(data,8,6)
  const pos = new Uint16Array(data,32,3*v)
  const norm = new Uint8Array(data,32+6*v,3*v)
  const rgb = new Uint8Array(data,32+9*v,3*v)
  const positions = new Float32Array(3*v), normals = new Float32Array(3*v)
  const vertexColors = new Float32Array(4*v), indices = new Int32Array(n)
  const lut = Float32Array.from({length:256},(_,i)=>(i/255)**2.2)
  // Rotate glTF to the solver's Z-up space, exactly as in the full loader.
  for (let i=0; i<v; i++) {
    positions[3*i] = a + pos[i]*(x-a)/65535
    positions[3*i+1] = -c - pos[2*v+i]*(z-c)/65535
    positions[3*i+2] = b + pos[v+i]*(y-b)/65535
    normals[3*i] = norm[i]/127-1
    normals[3*i+1] = 1-norm[2*v+i]/127
    normals[3*i+2] = norm[v+i]/127-1
    vertexColors[4*i] = lut[rgb[i]]
    vertexColors[4*i+1] = lut[rgb[v+i]]
    vertexColors[4*i+2] = lut[rgb[2*v+i]]
    vertexColors[4*i+3] = 1
  }
  decoder.decodeIndexBuffer(new Uint8Array(indices.buffer),n,4,new Uint8Array(data,32+12*v))
  for (let i=0;i<n;i++) if (indices[i]<0 || indices[i]>=v) throw Error('模型索引无效')
  return {name:id+'.glb',studioStyle:id,quickStyle:id,vertexCount:v,triangleCount:n/3,
    boundsMin:[a,-z,b],boundsMax:[x,-c,y],positions,normals,indices,vertexColors,
    vertexUv:null,triangleUv:null,baseColorTex:null,normalTex:null,baseColorLinear:[1,1,1]}
}

export function sourceTint(colors,index,light) {
  const k = 4*index, power = .48 + light/165
  const byte = i => Math.min(255,Math.round(255 * power * colors[k+i]**(1/2.2)))
  return 'rgb('+byte(0)+','+byte(1)+','+byte(2)+')'
}

