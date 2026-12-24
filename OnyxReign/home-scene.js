// A separate, low-angle studio scene. It never touches the playable position.
;(() => {
  const surface = document.getElementById('homeScene')
  const gl = surface.getContext('webgl', { antialias: true, alpha: true })
  if (!gl) return // The original photograph remains behind the canvas.

  const vertex = `
    attribute vec3 position, normal;
    uniform float angle, aspect, mirror;
    varying vec3 p, n, local;
    void main() {
      float c=cos(angle), s=sin(angle);
      mat2 rot=mat2(c,s,-s,c);
      local=position;
      p=position;
      p.xz=rot*p.xz;
      n=normal;
      n.xz=rot*n.xz;
      float depth=6.0-p.z;
      float offset=min(.48, .38*aspect);
      gl_Position=vec4(offset*depth+4.3*p.x/aspect,
        .16*depth+4.3*(mirror*p.y-1.15), depth*1.1-3.0, depth);
    }`
  const fragment = `
    precision highp float;
    varying vec3 p,n,local;
    uniform float mirror, board, aspect;
    float strip(float d,float width) { return exp(-d*d/(width*width)); }
    float shadow(vec2 center) {
      vec2 d=local.xz-center;
      return .72*exp(-dot(d,d)*3.)+.26*exp(-dot(d,d)*15.);
    }
    void main() {
      vec3 view=normalize(vec3(0.,1.15,6.)-p);
      float x=.5+.5*(min(.48,.38*aspect)+4.3*p.x/(aspect*(6.-p.z)));
      float light=smoothstep(.05,.72,x);
      vec3 color;
      float opacity=1.;
      if(board>.5) {
        vec2 cell=floor(local.xz+.5);
        float tile=mod(cell.x+cell.y,2.);
        float shade=shadow(vec2(0.))+shadow(vec2(1.,-1.))+shadow(vec2(-2.,-1.))+shadow(vec2(2.,1.));
        float shine=.27+.73*strip(p.x,.98);
        float value=(.055+.17*tile)*shine*(1.-min(.96,shade));
        vec2 seam=abs(fract(local.xz+.5)-.5);
        value+=.03*smoothstep(.494,.5,max(seam.x,seam.y));
        color=vec3(.73,.82,1.)*value;
        color*=1.-.67*smoothstep(1.,4.,-p.z);
      } else {
        vec3 N=normalize(n);
        vec3 R=reflect(-view,N);
        float edge=pow(1.-abs(dot(view,N)),3.);
        float key=strip(R.x+.66,.075)*smoothstep(-.6,.6,R.y);
        float side=strip(R.x-.82,.038)*smoothstep(-.8,.3,R.y);
        float soft=strip(R.x+.42,.28)*smoothstep(-.7,.8,R.y);
        float glint=strip(R.y-.46,.06)*(.2+.8*strip(R.x+.3,.36));
        float rim=edge*(.25+.55*abs(N.x));
        float value=.043+.035*N.y+.09*soft+.45*key+.57*side+.3*glint+rim;
        color=vec3(.69,.8,1.)*value+vec3(.005,.009,.024);
        if(mirror<0.) opacity=.36*(1.-smoothstep(0.,.62,p.y));
      }
      color=mix(vec3(.012,.018,.037),color,.17+.83*light);
      gl_FragColor=vec4(color,opacity);
    }`
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader))
      return
    }
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  const uniforms = {}
  for (const name of ['angle','aspect','mirror','board']) uniforms[name] = gl.getUniformLocation(program,name)
  const vertices = []
  function quad(a,b,c,d) {
    for (const v of [a,b,c,a,c,d]) vertices.push(...v)
  }
  const floor = (x,z) => [x,0,z,0,1,0]
  quad(floor(-4.5,-4.5),floor(3.5,-4.5),floor(3.5,3.5),floor(-4.5,3.5))

  // Turn the curved profiles around their vertical axes. Interpolated normals
  // keep the highlights continuous around each carved ring.
  const base = [[0,.38],[.02,.415],[.055,.43],[.09,.427],[.115,.405],[.13,.37],
    [.15,.38],[.18,.395],[.213,.38],[.24,.335],[.275,.29],[.3,.273],
    [.32,.28],[.345,.285],[.37,.25],[.39,.216]]
  function lathe(x,z,scale,profile) {
    const rows = profile.map(([y,r],j) => {
      const [y0,r0]=profile[Math.max(0,j-1)]
      const [y1,r1]=profile[Math.min(profile.length-1,j+1)]
      const len=Math.hypot(y1-y0,r1-r0)
      return Array.from({length:81},(_,i)=>{
        const angle=i*Math.PI/40, c=Math.cos(angle), s=Math.sin(angle)
        return [x+scale*r*c,scale*y,z+scale*r*s,c*(y1-y0)/len,(r0-r1)/len,s*(y1-y0)/len]
      })
    })
    for(let j=1;j<rows.length;j++) for(let i=0;i<80;i++)
      quad(rows[j-1][i],rows[j-1][i+1],rows[j][i+1],rows[j][i])
  }
  lathe(0,0,1,[...base,[.45,.185],[.57,.157],[.81,.138],[1,.14],[1.09,.16],
    [1.13,.19],[1.16,.25],[1.19,.272],[1.22,.267],[1.25,.215],[1.27,.175],
    [1.3,.19],[1.4,.245],[1.49,.291],[1.54,.297],[1.57,.285],[1.59,.16],
    [1.605,.109],[1.64,.107],[1.67,.085],[1.69,0]])
  function box(y,w,h,d) {
    for (let axis=0;axis<3;axis++) for (const sign of [-1,1]) {
      const corner=(a,b)=>{
        const v=[0,0,0], n=[0,0,0]
        v[axis]=n[axis]=sign
        v[(axis+1)%3]=a
        v[(axis+2)%3]=b
        return [w*v[0],y+h*v[1],d*v[2],...n]
      }
      quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1))
    }
  }
  box(1.81,.052,.18,.056)
  box(1.86,.16,.055,.055)
  const pawn=[...base,[.48,.16],[.62,.13],[.69,.15],[.72,.23],[.76,.24],[.8,.18],
    ...Array.from({length:24},(_,i)=>[1.01-.235*Math.cos((i+4)*Math.PI/27),.235*Math.sin((i+4)*Math.PI/27)])]
  for(const [x,z] of [[1,-1],[-2,-1],[2,1]]) lathe(x,z,.83,pawn)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
  for(const [name,offset] of [['position',0],['normal',12]]) {
    const loc=gl.getAttribLocation(program,name)
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,offset)
  }
  gl.enable(gl.DEPTH_TEST)
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  let angle=-.14, last=0, frame
  function render() {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform1f(uniforms.aspect,surface.width/surface.height)
    gl.uniform1f(uniforms.angle,angle)
    gl.uniform1f(uniforms.board,1)
    gl.uniform1f(uniforms.mirror,1)
    gl.drawArrays(gl.TRIANGLES,0,6)
    gl.uniform1f(uniforms.board,0)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.uniform1f(uniforms.mirror,-1)
    gl.drawArrays(gl.TRIANGLES,6,vertices.length/6-6)
    gl.disable(gl.BLEND)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniform1f(uniforms.mirror,1)
    gl.drawArrays(gl.TRIANGLES,6,vertices.length/6-6)
  }
  function tick(now) {
    if(now-last>=32) {
      angle+=Math.min(80,now-last)*(reducedMotion.matches ? .000055 : .00011)
      last=now
      render()
    }
    frame=requestAnimationFrame(tick)
  }
  function refresh() {
    cancelAnimationFrame(frame)
    if(document.hidden || !surface.clientWidth || !document.body.classList.contains('at-home')) return
    const scale=Math.min(devicePixelRatio,1920/surface.clientWidth,1440/surface.clientHeight)
    surface.width=Math.round(surface.clientWidth*scale)
    surface.height=Math.round(surface.clientHeight*scale)
    gl.viewport(0,0,surface.width,surface.height)
    render()
    last=performance.now()
    frame=requestAnimationFrame(tick)
  }
  surface.classList.add('active')
  new ResizeObserver(refresh).observe(surface)
  document.addEventListener('visibilitychange',refresh)
  surface.addEventListener('webglcontextlost',()=>{
    cancelAnimationFrame(frame)
    surface.classList.remove('active')
  })
})()
