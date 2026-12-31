import React from "react";
import { createCutIcon } from "./create-cut-icon";

export default createCutIcon("CutFile", ({ weight }) => <>
<path d="M6 4H18L26 12V20Q26 28 18 28H14Q6 28 6 20Z" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/><path d="M17 4V9Q17 13 21 13H26Z" fill="currentColor" fillRule="evenodd"/>
</>);
