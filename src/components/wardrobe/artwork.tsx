import { useCallback, useId, type ComponentProps } from "react";
import type { Fragrance } from "@/lib/schemas";

type Finish = "onyx" | "crystal" | "silver";

function Flacon({ finish, ...props }: { finish: Finish } & ComponentProps<"svg">) {
  const id = useId();
  const paint = (name: string) => `url(#${id}-${name})`;
  const onyx = finish === "onyx";
  const silver = finish === "silver";
  return (
    <svg aria-hidden viewBox="0 0 120 170" fill="none" {...props}>
      <defs>
        <linearGradient id={`${id}-metal`}>
          <stop stopColor="#555"/>
          <stop offset=".06" stopColor="#ddd"/>
          <stop offset=".19" stopColor="#fff"/>
          <stop offset=".38" stopColor="#aaa"/>
          <stop offset=".65" stopColor="#333"/>
          <stop offset=".85" stopColor="#141414"/>
          <stop offset=".95" stopColor="#aaa"/>
          <stop offset="1" stopColor="#333"/>
        </linearGradient>
        <linearGradient id={`${id}-glass`}>
          <stop stopColor="#777"/>
          <stop offset=".03" stopColor="#eee"/>
          <stop offset=".07" stopColor="#444"/>
          <stop offset=".12" stopColor="#bbb"/>
          <stop offset=".19" stopColor="#eee"/>
          <stop offset=".62" stopColor="#999"/>
          <stop offset=".84" stopColor="#666"/>
          <stop offset=".93" stopColor="#222"/>
          <stop offset=".97" stopColor="#bbb"/>
          <stop offset="1" stopColor="#666"/>
        </linearGradient>
        <linearGradient id={`${id}-ink`} x2=".85" y2=".5">
          <stop stopColor="#191919"/>
          <stop offset=".16" stopColor="#494949"/>
          <stop offset=".45" stopColor="#242424"/>
          <stop offset="1" stopColor="#080808"/>
        </linearGradient>
        <radialGradient id={`${id}-pearl`} cx=".3" cy=".24" r=".78">
          <stop stopColor="#fff"/>
          <stop offset=".12" stopColor="#aaa"/>
          <stop offset=".32" stopColor="#494949"/>
          <stop offset=".82" stopColor="#0c0c0c"/>
          <stop offset="1" stopColor="#777"/>
        </radialGradient>
        <pattern id={`${id}-reed`} width="4" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 0v5" stroke="#fff" strokeWidth="1.5" opacity=".74"/>
          <path d="M2 0v5" stroke="#000" opacity=".65"/>
        </pattern>
      </defs>
      <g stroke="#ccc" strokeWidth=".65">
        {silver ? (
          <>
            <rect x="45" y="35" width="30" height="16" rx="2" fill={paint("metal")}/>
            <circle cx="60" cy="23" r="20" fill={paint("pearl")}/>
            <rect x="25" y="49" width="70" height="114" rx="8" fill={paint("metal")}/>
            <rect x="27" y="54" width="66" height="104" rx="5" fill={paint("reed")} stroke="none"/>
            <path d="M27 53q33 3 66 0M26 156q34 4 68 0" stroke="#fff"/>
          </>
        ) : onyx ? (
          <>
            <rect x="42" y="55" width="36" height="17" fill={paint("metal")}/>
            <path d="M28 35h64l-6 24H34Z" fill={paint("ink")}/>
            <path d="m35 36 5 22m44-22-4 22" stroke="#999"/>
            <path d="M21 70h78l16 15v63l-14 15H19L5 148V85Z" fill={paint("ink")}/>
            <path d="M21 70h78l16 15H5Z" fill={paint("metal")} opacity=".65"/>
            <path d="M5 148h110l-14 15H19Z" fill="#080808"/>
            <path d="M15 78v80m89-80v80" stroke="#fff" opacity=".42"/>
            <path d="M9 87v59m12 12h77" strokeWidth="2" stroke="#fff" opacity=".75"/>
          </>
        ) : (
          <>
            <rect x="44" y="30" width="32" height="19" rx="3" fill={paint("metal")}/>
            <rect x="32" y="7" width="56" height="31" rx="4" fill={paint("metal")}/>
            <rect x="34" y="9" width="52" height="27" rx="2" fill={paint("reed")} stroke="none"/>
            <path d="M45 43h30" stroke="#000"/>
            <rect x="13" y="47" width="94" height="116" rx="18" fill={paint("glass")}/>
            <rect x="17" y="51" width="86" height="107" rx="15" stroke="#fff"/>
            <rect x="23" y="57" width="74" height="92" rx="11" fill="#000" opacity=".3"/>
            <path d="M23 71q37 3 74 0v66q0 12-12 12H35q-12 0-12-12Z" fill={paint("glass")}/>
            <path d="M15 83V65q0-16 16-16h17m-30 98q1 11 14 11h55q16 0 17-16" stroke="#fff" strokeWidth="2"/>
            <path d="M21 146q37 18 79 0" stroke="#333" strokeWidth="2"/>
          </>
        )}
      </g>
      <g transform={`translate(60 ${onyx ? 116 : 104})`}>
        {onyx ? (
          <circle r="21" stroke="#bbb" strokeWidth=".8"/>
        ) : (
          <rect x="-25" y="-21" width="50" height="42" rx="1.5" fill="#151515" stroke="#aaa" strokeWidth=".6"/>
        )}
        <image className="flacon-label" href="/mark.svg" x="-12" y="-15" width="24" height="30"/>
      </g>
    </svg>
  );
}

export function StillLife() {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 360 232" className="h-auto w-full max-w-[28rem]">
      <defs>
        <radialGradient id={`${id}-light`}>
          <stop stopColor="currentColor" stopOpacity=".24"/>
          <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id={`${id}-stone`}>
          <stop stopColor="#777"/>
          <stop offset=".18" stopColor="#444"/>
          <stop offset=".76" stopColor="#111"/>
          <stop offset="1" stopColor="#242424"/>
        </linearGradient>
      </defs>
      <ellipse cx="180" cy="116" rx="180" ry="116" fill={`url(#${id}-light)`}/>
      <ellipse cx="180" cy="203" rx="177" ry="18" fill={`url(#${id}-light)`}/>
      <path d="M44 163v19c0 13 123 13 123 0v-19M198 149v30c0 13 106 13 106 0v-30"
        fill={`url(#${id}-stone)`}/>
      <ellipse cx="105.5" cy="163" rx="61.5" ry="9" fill="#888"/>
      <ellipse cx="251" cy="149" rx="53" ry="9" fill="#aaa"/>
      <Flacon x="49" y="11" width="113" height="160" finish="onyx"/>
      <Flacon x="202" y="9" width="103" height="146" finish="silver"/>
      <path d="M104 187v19c0 16 148 16 148 0v-19" fill={`url(#${id}-stone)`}/>
      <ellipse cx="178" cy="187" rx="74" ry="12" fill="#808080" stroke="#ccc" strokeWidth=".6"/>
      <ellipse cx="178" cy="189" rx="57" ry="5" fill="#161616"/>
      <Flacon x="115" y="17" width="126" height="179" finish="crystal"/>
    </svg>
  );
}

export function BottleImage({ bottle }: { bottle: Pick<Fragrance, "photo" | "concentration"> }) {
  const { photo, concentration } = bottle;
  const showPhoto = useCallback((node: HTMLImageElement | null) => {
    if (!node || !photo) return;
    const url = URL.createObjectURL(photo);
    node.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  if (photo) {
    // Local object URLs require no Next.js optimization or network requests.
    // eslint-disable-next-line @next/next/no-img-element
    return <img ref={showPhoto} alt="" className="fragrance-photo size-full object-cover" loading="lazy" />;
  }
  const finish = concentration === "Parfum" || concentration === "Extrait" ? "onyx"
    : concentration === "EDP" || concentration === "EDT" ? "crystal" : "silver";
  return <Flacon finish={finish} className="size-full p-2 drop-shadow-lg" />;
}
