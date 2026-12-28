import React from "react";
import { createCutIcon } from "./create-cut-icon";

/** Build: a tilted Thor-style hammer, matching the Early builder badge. */
export default createCutIcon("CutBuild", ({ weight }) => <g transform="translate(16 16) scale(0.869) translate(-20.078 0.072) rotate(-40)">
<path d="M6 3H22Q26 3 26 7V12H10Q6 12 6 8Z" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/><path d="M14.6000 13.3920L14.6000 26.2000L16.0080 26.2000Q17.4000 26.2000 17.4000 24.8080L17.4000 12.0000L15.9920 12.0000Q14.6000 12.0000 14.6000 13.3920Z" fill="currentColor" fillRule="evenodd"/><path d="M13.7920 29.4000L19.6000 29.4000L19.6000 27.9920Q19.6000 26.6000 18.2080 26.6000L12.4000 26.6000L12.4000 28.0080Q12.4000 29.4000 13.7920 29.4000Z" fill="currentColor" fillRule="evenodd"/>
</g>);
