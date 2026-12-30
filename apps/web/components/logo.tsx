import { cn } from "@/lib/utils";

const LETTER =
  "M309 404H783V481H702V913L621 833V648H483C524 663 547 702 547 740C547 785 520 815 476 824L515.5 906L477 919.5L436 847C365 850 314 822 314 765C314 731 342 703.5 375 703.5C406 703.5 408 744 445 744C462 744 473 732 473 716C473 694 446 668 401 643L334 600.5V557H621V481H309Z";
const BAND = "M190.0 424.0C190.0 146.0 902.0 146.0 902.0 424.0";
const PAD = "M293.3 271.9C428.4 196.7 663.6 196.7 798.7 271.9";
const NAME =
  "M555 -488Q531 -532 489 -555Q447 -578 391 -578Q329 -578 281 -550Q233 -522 206 -470Q179 -418 179 -350Q179 -280 206.5 -228Q234 -176 283 -148Q332 -120 397 -120Q477 -120 528 -162.5Q579 -205 595 -281H355V-388H733V-266Q719 -193 673 -131Q627 -69 554.5 -31.5Q482 6 392 6Q291 6 209.5 -39.5Q128 -85 81.5 -166Q35 -247 35 -350Q35 -453 81.5 -534.5Q128 -616 209.5 -661.5Q291 -707 391 -707Q509 -707 596 -649.5Q683 -592 716 -488ZM1367 -554 1008 300L881 243L995 -14L773 -554H930L1073 -167L1218 -554ZM1659 -563Q1721 -563 1767.5 -538Q1814 -513 1842 -475V-554H1983V40L1842 -23V-81Q1815 -42 1767.5 -16.5Q1720 9 1658 9Q1588 9 1530.5 -27Q1473 -63 1439.5 -128.5Q1406 -194 1406 -279Q1406 -363 1439.5 -428Q1473 -493 1530.5 -528Q1588 -563 1659 -563ZM1695 -440Q1656 -440 1623 -421Q1590 -402 1569.5 -365.5Q1549 -329 1549 -279Q1549 -229 1569.5 -191.5Q1590 -154 1623.5 -134Q1657 -114 1695 -114Q1734 -114 1768 -133.5Q1802 -153 1822 -189.5Q1842 -226 1842 -277Q1842 -328 1822 -364.5Q1802 -401 1768 -420.5Q1734 -440 1695 -440ZM2648 -325V40L2508 -23V-306Q2508 -372 2475 -407.5Q2442 -443 2385 -443Q2327 -443 2293.5 -407.5Q2260 -372 2260 -306V40L2120 -23V-554H2260V-485Q2288 -521 2331.5 -541.5Q2375 -562 2427 -562Q2526 -562 2587 -499.5Q2648 -437 2648 -325ZM3035 -439H2938V40L2796 -24V-439H2733V-554H2796V-582Q2796 -684 2854 -732Q2912 -780 3029 -777V-659Q2978 -660 2958 -642Q2938 -624 2938 -577V-554H3035ZM3678 -554 3319 300L3192 243L3306 -14L3084 -554H3241L3384 -167L3529 -554Z";

/** The letter ज्ञ (gya) wearing headphones, simplified so it stays clear at small sizes. */
function SmallMark({ className }: { className?: string }) {
  return (
    <svg viewBox="132 134 828 828" fill="currentColor" aria-hidden className={className}>
      <path d={LETTER} />
      <path d={BAND} fill="none" stroke="currentColor" strokeWidth="52" />
      <path d={PAD} fill="none" stroke="currentColor" strokeWidth="84" strokeLinecap="round" />
      <rect x="132" y="396" width="126" height="296" rx="56" />
      <rect x="834" y="396" width="126" height="296" rx="56" />
    </svg>
  );
}

/** An ear cup with its cushion, drawn for the left side. */
function EarCup() {
  return (
    <>
      <path d="M212 404H196C158 404 138 446 138 544S158 684 196 684H212A12 12 0 0 0 224 672V416A12 12 0 0 0 212 404Z" />
      <rect x="238" y="424" width="46" height="240" rx="23" />
    </>
  );
}

/** Mark and name side by side. The link around it gets its accessible name from the label. */
export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span role="img" aria-label="Gyanfy" className={cn("text-logo flex items-center gap-2", className)}>
      <SmallMark className={cn("size-8 shrink-0", markClassName)} />
      <svg viewBox="35 -777 3643 1077" fill="currentColor" aria-hidden className="h-6 w-auto shrink-0">
        <path d={NAME} />
      </svg>
    </span>
  );
}

/** The full logo, mark above name, for places with room for the detail. */
export function LogoStacked({ className }: { className?: string }) {
  return (
    <svg viewBox="130 170 832 1036" fill="currentColor" role="img" aria-label="Gyanfy" className={cn("text-logo", className)}>
      <path d={LETTER} />
      <path d={BAND} fill="none" stroke="currentColor" strokeWidth="44" />
      <path d={PAD} fill="none" stroke="currentColor" strokeWidth="78" strokeLinecap="round" />
      <EarCup />
      <g transform="matrix(-1 0 0 1 1092 0)">
        <EarCup />
      </g>
      <path d={NAME} transform="translate(238 1152) scale(0.166)" />
    </svg>
  );
}
