
import React from 'react';
import { BlockRenderer } from './BlockRenderer';

interface ContentRendererProps {
  text: string;
}

export const ContentRenderer: React.FC<ContentRendererProps> = ({ text }) => {
  const blocks = text.split('\n\n');
  
  return (
    <>
      {blocks.map((block, index) => (
        <BlockRenderer key={index} block={block} index={index} />
      ))}
    </>
  );
};
