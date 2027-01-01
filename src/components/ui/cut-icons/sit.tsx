import React from "react";
import { createCutIcon } from "./create-cut-icon";

export default createCutIcon("CutSit", ({ weight }) => <>
<circle cx="12" cy="6.5" r="3.5" fill="currentColor"/><path d="M12 13V21H21V28" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/><path d="M13 15.5H20" fill="none" stroke="currentColor" strokeWidth={weight}/>
</>);
