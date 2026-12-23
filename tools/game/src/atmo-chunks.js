// Global shader-chunk upgrades, applied once per game session and restored on dispose:
//  * fog: exponential HEIGHT fog + drifting ground mist + a warm glow toward the dawn azimuth, for every fogged material
//    (built-in, instanced, custom ShaderMaterials that include the standard fog chunks). The extra parameters are three shared
//    Vector4s: their clone() returns themselves, so UniformsUtils.clone() hands the same instance to every material and no
//    per-material bookkeeping is needed. All-zero parameters reproduce stock FogExp2, and a chunk that does not look like we
//    expect is simply left alone.
//  * image-based light: a shared per-channel `iblGain` (rgb, w = enabled) on the PMREM environment (diffuse + specular), so the sky's ambient can
//    follow the time of day and lightning flashes smoothly every frame without regenerating the environment map (it defaults to 1 if a material lacks it).
//  * shadows: PCFSoftShadowMap gets a rotated 12-tap Vogel-disc filter (smooth penumbra of `shadow.radius` texels) and a fade
//    toward "unshadowed" at the edge of the shadow frustum, instead of the stock fixed 1.5-texel kernel.
import * as THREE from "three";

const FOG_PARS_VERT = /* glsl */`
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vFogWPos;
#endif
`;
const FOG_VERT = /* glsl */`
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogWPos = cameraPosition + mvPosition.xyz * mat3( viewMatrix );   // v * M == transpose(M) * v: view -> world offset
#endif
`;
const FOG_PARS_FRAG = /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogWPos;
	uniform vec4 fogH;      // x: height falloff (1/m, 0 = stock fog), y: reference height, z: ground mist amount, w: time
	uniform vec4 fogGlow;   // rgb: glow colour toward the glow azimuth, a: broad dawn glow
	uniform vec4 fogAz;     // xy: glow azimuth (unit vector in xz)
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	float fogHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
	float fogNoise( vec2 p ) {
		vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
		return mix( mix( fogHash( i ), fogHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( fogHash( i + vec2( 0.0, 1.0 ) ), fogHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
	}
#endif
`;
const FOG_FRAG = /* glsl */`
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		vec3 fogMixCol = fogColor;
		if ( fogH.x > 0.0 ) {
			vec3 fogRay = vFogWPos - cameraPosition;
			float fogLen = max( length( fogRay ), 0.001 );
			float fogE = fogH.x * fogRay.y;
			float fogI = abs( fogE ) < 0.003 ? 1.0 : ( 1.0 - exp( clamp( - fogE, -10.0, 10.0 ) ) ) / fogE;
			float fogTau = fogDensity * exp( clamp( - fogH.x * ( cameraPosition.y - fogH.y ), -8.0, 3.0 ) ) * fogLen * fogI;
			if ( fogH.z > 0.0 ) {
				vec2 fq = vFogWPos.xz * 0.032 + vec2( fogH.w * 0.018, fogH.w * 0.011 );
				float fogN = fogNoise( fq ) * 0.6 + fogNoise( fq * 2.17 + 5.3 + fogH.w * 0.006 ) * 0.4;
				float fogLow = exp( - max( vFogWPos.y - fogH.y, 0.0 ) * 0.22 );
				fogTau *= max( 1.0 + fogH.z * fogLow * ( fogN * 2.2 - 0.9 ), 0.05 );
			}
			fogFactor = 1.0 - exp( - fogTau * fogTau );
			float fogXZl = length( fogRay.xz );
			vec2 fogA = fogXZl > 0.001 ? fogRay.xz / fogXZl : fogAz.xy;
			float fogAzf = 0.35 + 0.65 * pow( max( dot( fogA, fogAz.xy ), 0.0 ), 2.0 );
			float fogUp = exp( - max( fogRay.y / fogLen, 0.0 ) * 6.0 );
			fogMixCol += fogGlow.rgb * ( fogAzf + 0.5 * fogAzf * fogAzf * fogGlow.a ) * fogUp;
		}
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		vec3 fogMixCol = fogColor;
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogMixCol, fogFactor );
#endif
`;

// 12 Vogel-disc offsets, baked as literals (no sin/cos in the shader loop)
const DISK = Array.from({ length: 12 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 12), a = i * 2.39996323; return `vec2( ${(Math.cos(a) * r).toFixed(4)}, ${(Math.sin(a) * r).toFixed(4)} )`; }).join(", ");
const PCF_SOFT = /* glsl */`#elif defined( SHADOWMAP_TYPE_PCF_SOFT )

			// rotated 12-tap Vogel disc: smooth penumbra, width = shadowRadius texels, per-pixel rotation hides the pattern
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			const vec2 shadowDisk[ 12 ] = vec2[ 12 ]( ${DISK} );
			float sAng = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			vec2 sRot = vec2( cos( sAng ), sin( sAng ) );
			float sAcc = 0.0;
			for ( int i = 0; i < 12; i ++ ) {
				vec2 so = shadowDisk[ i ];
				so = vec2( so.x * sRot.x - so.y * sRot.y, so.x * sRot.y + so.y * sRot.x );
				sAcc += texture2DCompare( shadowMap, shadowCoord.xy + so * texelSize * shadowRadius, shadowCoord.z );
			}
			shadow = sAcc * ( 1.0 / 12.0 );
			vec2 sEdge = abs( shadowCoord.xy * 2.0 - 1.0 );
			shadow = mix( 1.0, shadow, 1.0 - smoothstep( 0.72, 1.0, max( sEdge.x, sEdge.y ) ) );

		`;

const FOG_KEYS = ["fogH", "fogGlow", "fogAz"];
const IBL_DECL = "uniform vec4 iblGain;\n\tvec3 iblK() { return iblGain.w > 0.5 ? iblGain.xyz : vec3( 1.0 ); }\n";

// one process-wide patch state (the chunk objects are global to this bundle's three copy)
let users = 0, saved = null, shared = null;

const sharedVec4 = (x = 0, y = 0, z = 0, w = 0) => { const v = new THREE.Vector4(x, y, z, w); v.clone = () => v; return v; };

export function installChunks() {
  if (users++ > 0) return shared;
  const C = THREE.ShaderChunk;
  saved = { chunks: {}, uniforms: [] };
  shared = { H: sharedVec4(0, 0, 0, 0), GLOW: sharedVec4(0, 0, 0, 0), AZ: sharedVec4(0, 1, 0, 0), IBL: sharedVec4(1, 1, 1, 1), fogPatched: false, shadowPatched: false, iblPatched: false };
  try {
    const need = ["fog_pars_vertex", "fog_vertex", "fog_pars_fragment", "fog_fragment"];
    if (need.every((k) => typeof C[k] === "string" && C[k].includes("vFogDepth"))) {
      for (const k of need) saved.chunks[k] = C[k];
      C.fog_pars_vertex = FOG_PARS_VERT; C.fog_vertex = FOG_VERT; C.fog_pars_fragment = FOG_PARS_FRAG; C.fog_fragment = FOG_FRAG;
      const vals = { fogH: shared.H, fogGlow: shared.GLOW, fogAz: shared.AZ };
      const extend = (u) => { if (!u || !u.fogColor) return; for (const k of FOG_KEYS) if (!u[k]) { u[k] = { value: vals[k] }; saved.uniforms.push([u, k]); } };
      extend(THREE.UniformsLib.fog);
      for (const id in THREE.ShaderLib) extend(THREE.ShaderLib[id].uniforms);
      shared.fogPatched = true;
    }
  } catch (e) { console.warn("atmosphere: fog chunk patch skipped", e); }
  try {
    const src = C.envmap_physical_pars_fragment;
    if (typeof src === "string" && src.includes("#ifdef USE_ENVMAP") && src.split("* envMapIntensity;").length === 3) {
      saved.chunks.envmap_physical_pars_fragment = src;
      C.envmap_physical_pars_fragment = src.replace("#ifdef USE_ENVMAP", "#ifdef USE_ENVMAP\n\t" + IBL_DECL).split("* envMapIntensity;").join("* envMapIntensity * iblK();");
      const extend = (u) => { if (u && u.envMapIntensity && !u.iblGain) { u.iblGain = { value: shared.IBL }; saved.uniforms.push([u, "iblGain"]); } };
      extend(THREE.UniformsLib.envmap);
      for (const id in THREE.ShaderLib) extend(THREE.ShaderLib[id].uniforms);
      shared.iblPatched = true;
    }
  } catch (e) { console.warn("atmosphere: ibl chunk patch skipped", e); }
  try {
    const src = C.shadowmap_pars_fragment;
    const a = src.indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )"), b = src.indexOf("#elif defined( SHADOWMAP_TYPE_VSM )", a);
    if (a > 0 && b > a && src.includes("texture2DCompare")) {
      saved.chunks.shadowmap_pars_fragment = src;
      C.shadowmap_pars_fragment = src.slice(0, a) + PCF_SOFT + src.slice(b);
      shared.shadowPatched = true;
    }
  } catch (e) { console.warn("atmosphere: shadow chunk patch skipped", e); }
  return shared;
}

export function uninstallChunks() {
  if (--users > 0 || !saved) return;
  const C = THREE.ShaderChunk;
  for (const k in saved.chunks) C[k] = saved.chunks[k];
  for (const [u, k] of saved.uniforms) delete u[k];
  saved = null; shared = null; users = 0;
}
