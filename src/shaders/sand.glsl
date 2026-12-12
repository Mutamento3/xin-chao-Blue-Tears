precision highp float;
  varying vec2 v_uv;
  uniform vec2 u_res;

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    vec2 uv = v_uv;
    vec2 fragPos = gl_FragCoord.xy;

    float sandGrain = noise2D(fragPos * 0.28) * 0.6 + noise2D(fragPos * 0.75 + 19.3) * 0.4;
    float sandRelief = noise2D(fragPos * 0.42 + vec2(5.2, 8.7));
    float macroPatch = noise2D(uv * 6.5 + vec2(2.3, 4.1));

    // 珍珠雾白至浅暖贝母沙色基底 (#DDDAD3 -> #ECE9E2)
    float beachGrad = smoothstep(0.32, 0.92, uv.x);
    vec3 beachColor = mix(vec3(0.855, 0.848, 0.830), vec3(0.916, 0.906, 0.888), beachGrad)
                    + (sandGrain - 0.5) * 0.020;

    // 参照图2 (image_654fd0.jpg)：在沙滩右下前景、右上角及外侧区域烘焙真实的立体粗细沙粒凹凸与微孔颗粒质感
    float cornerGranuleMask = clamp(
      smoothstep(0.42, 0.95, uv.y) * smoothstep(0.46, 0.86, uv.x) * 1.15 +
      smoothstep(0.38, 0.02, uv.y) * smoothstep(0.56, 0.90, uv.x) * 0.85 +
      smoothstep(0.66, 0.94, uv.x) * (0.45 + 0.55 * macroPatch) * 0.68,
      0.0, 1.0
    );
    float granuleBump = (sandGrain - sandRelief) * 0.135 * cornerGranuleMask;
    float pebbleDimple = smoothstep(0.72, 0.86, sandGrain * (1.0 - sandRelief) * 2.4) * 0.068 * cornerGranuleMask;
    beachColor += vec3(1.0, 0.99, 0.96) * max(0.0, granuleBump)
                - vec3(0.18, 0.19, 0.20) * (max(0.0, -granuleBump) + pebbleDimple);

    gl_FragColor = vec4(clamp(beachColor, 0.0, 1.0), 1.0);
  }
