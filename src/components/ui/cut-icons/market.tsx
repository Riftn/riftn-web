import React from "react";
import { createCutIcon } from "./create-cut-icon";

/** Market: a shopping basket (buy and sell), distinct from the Stores shop front. */
export default createCutIcon("CutMarket", ({ weight }) => <>
<path d="M4 13h24l-2.5 13h-19ZM10 13l5-8M22 13l-5-8M11 17v5M16 17v5M21 17v5" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinecap="round" strokeLinejoin="round"/>
</>);
