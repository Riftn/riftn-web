import React from "react";
import { createCutIcon } from "./create-cut-icon";

// Bounties: the target with a star, the same subject as the page's theme artwork.
const STAR = "M24.50 18.00L26.09 22.02L30.40 22.28L27.07 25.03L28.14 29.22L24.50 26.90L20.86 29.22L21.93 25.03L18.60 22.28L22.91 22.02Z";

export default createCutIcon("CutTarget", ({ weight, maskId }) => <>
<mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32"><rect width="32" height="32" fill="white"/><path d={STAR} fill="black" stroke="black" strokeWidth={3.2} strokeLinejoin="round"/></mask>
<g mask={`url(#${maskId})`}><circle cx="14" cy="15" r="11" fill="none" stroke="currentColor" strokeWidth={weight * 1.2}/><circle cx="14" cy="15" r="6.2" fill="none" stroke="currentColor" strokeWidth={weight * 1.2}/><circle cx="14" cy="15" r="2.2" fill="currentColor"/></g><path d={STAR} fill="currentColor" stroke="currentColor" strokeWidth={0.8} strokeLinejoin="round"/>
</>);
