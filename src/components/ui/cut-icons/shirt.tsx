import React from "react";
import { createCutIcon } from "./create-cut-icon";

export default createCutIcon("CutShirt", ({ weight }) => <>
<path d="M11 5L4 9L6 15L9 14V27H23V14L26 15L28 9L21 5C20 9 12 9 11 5Z" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/>
</>);
