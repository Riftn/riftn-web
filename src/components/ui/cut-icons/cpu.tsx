import React from "react";
import { createCutIcon } from "./create-cut-icon";

export default createCutIcon("CutCpu", ({ weight }) => <>
<path d="M12 2.5V7M20 2.5V7M12 25V29.500M20 25V29.500M2.500 12H7M2.500 20H7M25 12H29.500M25 20H29.500" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinecap="butt"/><path d="M7 7H25V25H7ZM12.500 12.500H19.500V19.500H12.500Z" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="miter"/>
</>);
