import React from "react";
import { createCutIcon } from "./create-cut-icon";

export default createCutIcon("CutStand", ({ weight }) => <>
<circle cx="16" cy="6" r="3.5" fill="currentColor"/><path d="M9 14H23M16 14V20M11 29L16 20L21 29" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/>
</>);
