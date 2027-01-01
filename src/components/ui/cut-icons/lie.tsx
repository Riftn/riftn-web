import React from "react";
import { createCutIcon } from "./create-cut-icon";

export default createCutIcon("CutLie", ({ weight }) => <>
<circle cx="7" cy="15" r="3.5" fill="currentColor"/><path d="M12.5 17H20L24 12V17H29" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/><path d="M4 24H28" fill="none" stroke="currentColor" strokeWidth={weight}/>
</>);
