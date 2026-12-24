import { useId } from 'react'
import './LumiMascot.css'

export type LumiState = 'idle' | 'wave' | 'think' | 'analysis' | 'talk' | 'success' | 'sleep' | 'error'

export default function LumiMascot({ state }: { state: LumiState }) {
  const id = useId().replace(/:/g, '')
  return <span className="lumi" data-state={state} aria-hidden="true"><svg viewBox="0 0 440 345" xmlns="http://www.w3.org/2000/svg" className="lumi-svg" aria-hidden="true">
<defs>
<radialGradient id={id + "_ceramic"} cx="31%" cy="17%" r="93%"><stop stopColor="#fff"/><stop offset=".37" stopColor="#fafaf8"/><stop offset=".7" stopColor="#e4ebe5"/><stop offset=".9" stopColor="#bed0c1"/><stop offset="1" stopColor="#a6baa9"/></radialGradient>
<linearGradient id={id + "_arm"} x2="1" y2=".85"><stop stopColor="#fff"/><stop offset=".5" stopColor="#eff4f0"/><stop offset="1" stopColor="#b5c9b8"/></linearGradient>
<linearGradient id={id + "_trim"} x2=".7" y2="1"><stop stopColor="#afe3b6"/><stop offset=".35" stopColor="#60b46b"/><stop offset=".85" stopColor="#387b41"/><stop offset="1" stopColor="#235029"/></linearGradient>
<radialGradient id={id + "_screen"} cx="40%" cy="0%" r="100%"><stop stopColor="#4a684e"/><stop offset=".37" stopColor="#304e34"/><stop offset=".8" stopColor="#1c361f"/><stop offset="1" stopColor="#142516"/></radialGradient>
<linearGradient id={id + "_eye"} x2="0" y2="1"><stop stopColor="#edfbef"/><stop offset="1" stopColor="#81de8e"/></linearGradient>
<linearGradient id={id + "_gold"} x2="1" y2="1"><stop stopColor="#fff0bd"/><stop offset=".38" stopColor="#ebc678"/><stop offset="1" stopColor="#a67732"/></linearGradient>
<linearGradient id={id + "_glass"} x2="1" y2="1"><stop stopColor="#d9f6dd" stopOpacity=".93"/><stop offset=".5" stopColor="#67ca74" stopOpacity=".8"/><stop offset="1" stopColor="#4eac5b" stopOpacity=".9"/></linearGradient>
<radialGradient id={id + "_shadow"}><stop stopColor="#4b6d4f" stopOpacity=".25"/><stop offset="1" stopColor="#4b6d4f" stopOpacity="0"/></radialGradient>
<filter id={id + "_glow"} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id={id + "_panelShadow"} x="-30%" y="-40%" width="160%" height="180%"><feDropShadow dx="0" dy="5" stdDeviation="8" floodColor="#4abc59" floodOpacity=".3"/></filter>
<clipPath id={id + "_clip"}><rect x="143" y="212" width="154" height="89" rx="10"/></clipPath>
</defs>
<ellipse className="ground" cx="220" cy="326" rx="81" ry="10" fill={"url(#" + id + "_shadow)"}/>
<g className="bot">
<g className="torso">
<path d="M165 185 C181 169 202 170 220 171 C238 170 259 169 275 185 C286 207 280 243 266 262 C252 282 234 293 220 293 C206 293 188 282 174 262 C160 243 154 207 165 185Z" fill={"url(#" + id + "_ceramic)"} stroke="#c0d1c2" strokeWidth=".65"/>
<path d="M164 207 Q177 226 187 264 Q169 249 162 225Z M276 207 Q263 226 253 264 Q271 249 278 225Z" fill={"url(#" + id + "_trim)"}/>
<ellipse cx="220" cy="183" rx="38" ry="11" fill={"url(#" + id + "_trim)"}/>
<ellipse cx="220" cy="180" rx="30" ry="7" fill="#3a593e"/>
<path className="chestStar" d="M220 203 C224 216 227 219 240 223 C227 227 224 230 220 243 C216 230 213 227 200 223 C213 219 216 216 220 203Z" fill={"url(#" + id + "_gold)"} stroke="#d3b066" strokeWidth=".6"/>
<path d="M165 197 Q170 177 191 179" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round"/>
</g>
<g className="leftShoulder">
<ellipse cx="165" cy="199" rx="9" ry="11" fill="#517d57"/>
<path d="M169 191 C158 185 148 194 143 205 L132 226 C128 235 134 243 143 241 C150 239 157 225 163 218 L175 204 Q177 196 169 191Z" fill={"url(#" + id + "_arm)"} stroke="#b9cbbc" strokeWidth=".6"/>
<g className="leftElbow"><ellipse cx="139" cy="235" rx="10" ry="9" fill={"url(#" + id + "_trim)"} transform="rotate(24 139 235)"/><path d="M131 232 C123 232 117 245 115 255 C112 266 117 273 125 273 C137 274 144 260 147 247 C149 238 140 233 131 232Z" fill={"url(#" + id + "_arm)"} stroke="#b9cbbc" strokeWidth=".6"/><path d="M130 239 Q140 237 145 243" stroke="#fff" strokeWidth="2" strokeOpacity=".9" fill="none" strokeLinecap="round"/></g>
</g>
<g className="rightShoulder">
<ellipse cx="275" cy="199" rx="9" ry="11" fill="#517d57"/>
<path d="M271 191 C282 185 292 194 297 205 L308 226 C312 235 306 243 297 241 C290 239 283 225 277 218 L265 204 Q263 196 271 191Z" fill={"url(#" + id + "_arm)"} stroke="#b9cbbc" strokeWidth=".6"/>
<g className="rightElbow"><ellipse cx="301" cy="235" rx="10" ry="9" fill={"url(#" + id + "_trim)"} transform="rotate(-24 301 235)"/><path d="M309 232 C317 232 323 245 325 255 C328 266 323 273 315 273 C303 274 296 260 293 247 C291 238 300 233 309 232Z" fill={"url(#" + id + "_arm)"} stroke="#b9cbbc" strokeWidth=".6"/><path d="M310 239 Q300 237 295 243" stroke="#fff" strokeWidth="2" strokeOpacity=".9" fill="none" strokeLinecap="round"/></g>
</g>
<g className="head">
<path d="M105 117 C105 59 153 27 220 27 C287 27 335 59 335 117 C335 175 290 200 220 200 C150 200 105 175 105 117Z" fill={"url(#" + id + "_ceramic)"} stroke="#bfd1c2" strokeWidth=".8"/>
<path d="M111 89 C126 57 153 35 198 29 C169 39 149 58 137 74 Q125 86 111 89Z" fill={"url(#" + id + "_trim)"}/>
<path d="M121 116 C121 73 155 53 220 53 C285 53 319 73 319 116 C319 159 285 181 220 181 C155 181 121 159 121 116Z" fill="#92a795"/>
<path d="M124 116 C124 75 157 56 220 56 C283 56 316 75 316 116 C316 157 283 178 220 178 C157 178 124 157 124 116Z" fill={"url(#" + id + "_screen)"}/>
<path d="M139 88 Q166 64 219 65 Q249 65 269 71" fill="none" stroke="#fff" strokeWidth="5" strokeOpacity=".09" strokeLinecap="round"/>
<path d="M125 157 Q150 183 220 185" fill="none" stroke="#fff" strokeOpacity=".64" strokeWidth="1.4" strokeLinecap="round"/>
<g className="expression" filter={"url(#" + id + "_glow)"} fill={"url(#" + id + "_eye)"}>
<g className="openEyes"><rect x="169" y="97" width="23" height="36" rx="11.5"/><rect x="248" y="97" width="23" height="36" rx="11.5"/><ellipse cx="176" cy="104" rx="3.3" ry="4" fill="#fff" opacity=".62"/><ellipse cx="255" cy="104" rx="3.3" ry="4" fill="#fff" opacity=".62"/></g>
<g className="happyEyes" stroke="#b8eebf" strokeWidth="6.5" strokeLinecap="round" fill="none"><path d="M169 120 Q180.5 98 192 120"/><path d="M248 120 Q259.5 98 271 120"/></g>
<g className="sleepEyes" stroke="#a3ddab" strokeWidth="4" strokeLinecap="round" fill="none"><path d="M169 118 Q180.5 114 192 118"/><path d="M248 118 Q259.5 114 271 118"/></g>
<path className="smile" d="M210 142 Q220 151 230 142" stroke="#b7eebe" strokeWidth="3.5" strokeLinecap="round" fill="none"/><ellipse className="mouth" cx="220" cy="145" rx="5" ry="5"/><ellipse className="surprise" cx="220" cy="145" rx="5.5" ry="7"/>
</g></g>
<g className="thinkDots" fill="#8ad694"><circle cx="340" cy="66" r="4"/><circle cx="353" cy="57" r="5"/><circle cx="368" cy="48" r="6"/></g>
<g className="projector"><circle cx="220" cy="222" r="13" stroke="#99e7a3" strokeWidth="1.3" fill="none"/><circle cx="220" cy="222" r="22" stroke="#99e7a3" strokeWidth=".8" fill="none" opacity=".55"/><path d="M220 222 L143 212 L297 212Z" fill="#95e6a0" opacity=".2"/></g>
<g className="hologram"><rect x="143" y="212" width="154" height="89" rx="10" fill={"url(#" + id + "_glass)"} stroke="#dff7e2" strokeWidth="1.4" filter={"url(#" + id + "_panelShadow)"}/>
<path d="M151 227 V221 H161 M279 221 H289 V227 M151 285 V293 H161 M279 293 H289 V285" stroke="#f0fbf1" strokeWidth="1.4" fill="none"/>
<g className="panelData"><circle cx="160" cy="227" r="2" fill="#fff"/><rect x="166" y="225" width="46" height="3" rx="1.5" fill="#f3fcf4" opacity=".85"/><path d="M155 280 H224 M155 266 H224 M155 252 H224" stroke="#e8faeb" strokeOpacity=".35" strokeWidth=".7"/>
<g fill="#effbf0"><rect className="bar b1" x="159" y="266" width="8" height="16" rx="2"/><rect className="bar b2" x="172" y="259" width="8" height="23" rx="2"/><rect className="bar b3" x="185" y="264" width="8" height="18" rx="2"/><rect className="bar b4" x="198" y="245" width="8" height="37" rx="2"/><rect className="bar b5" x="211" y="236" width="8" height="46" rx="2"/></g>
<circle cx="261" cy="254" r="17" fill="none" stroke="#dbf7df" strokeWidth="6" strokeOpacity=".4"/><circle className="donut" cx="261" cy="254" r="17" fill="none" stroke="#f4fdf6" strokeWidth="6" strokeDasharray="85 107" strokeLinecap="round" transform="rotate(-90 261 254)"/><rect x="240" y="282" width="40" height="2.5" rx="1" fill="#dff8e3"/><rect x="246" y="288" width="29" height="2.5" rx="1" fill="#dff8e3" opacity=".5"/></g>
<g clipPath={"url(#" + id + "_clip)"}><rect className="scanline" x="143" y="212" width="154" height="3" fill="#fff" opacity=".7"/></g></g>
<g className="sparkles" fill={"url(#" + id + "_gold)"}><path d="M91 103 L96 115 L108 120 L96 125 L91 137 L86 125 L74 120 L86 115Z"/><path d="M352 128 L356 137 L365 141 L356 145 L352 154 L348 145 L339 141 L348 137Z"/><path d="M330 45 L333 52 L340 55 L333 58 L330 65 L327 58 L320 55 L327 52Z"/></g>
<g className="sleepText" fill="#89b98f" fontFamily="system-ui" fontWeight="600"><text x="339" y="75" fontSize="15">z</text><text x="354" y="60" fontSize="20">z</text><text x="371" y="42" fontSize="25">Z</text></g>
</g>
</svg></span>
}
