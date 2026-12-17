import React from 'react';
import { BlueprintPreviewSurface, buildPublicBlueprintExample, type ExampleId, type SectionId } from './BlueprintPreviewSurface';
export { EXAMPLE_MANIFESTS, EXAMPLE_SECTIONS, buildPublicBlueprintExample } from './BlueprintPreviewSurface';

// Accept selection IDs only; never render caller-provided text, HTML or URLs.
export async function createSyntheticBlueprintPdf(example: ExampleId, sections: SectionId[]) {
  const projection = buildPublicBlueprintExample(example, sections, 'PDF');
  if (!projection.sections.length) throw Error('EMPTY_PUBLIC_EXAMPLE');
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({orientation:'portrait', unit:'mm', format:'a4', putOnlyUsedFonts:true});
  pdf.setProperties({title:'CAPITAL-AI - Synthetischer Enterprise Blueprint', subject:'Fiktives Beispiel - keine kommerzielle Freigabe'});
  const margin = 16, width = 178;
  let y = 18;
  const paragraph = (value:string, size:number, bold=false) => {
    pdf.setFont('helvetica', bold?'bold':'normal');
    pdf.setFontSize(size);
    const lines: string[] = pdf.splitTextToSize(value.replaceAll('→',' > '), width);
    for (const line of lines) {
      if (y > 270) { pdf.addPage(); y = 18; }
      pdf.text(line, margin, y);
      y += size * 0.45;
    }
    y += 3;
  };
  paragraph('CAPITAL-AI | Enterprise Blueprint', 17, true);
  paragraph('SYNTHETISCHES BEISPIEL - keine Kundendaten, keine kommerzielle Freigabe.', 11, true);
  paragraph(projection.example, 14, true);
  for (const section of projection.sections) {
    paragraph(section.heading, 12, true);
    paragraph(section.text, 11);
  }
  return pdf;
}

// Website adapter only. The MCP entry imports the common surface directly.
async function exportWebsitePdf(example:ExampleId, sections:SectionId[]) {
  const pdf=await createSyntheticBlueprintPdf(example,sections);
  pdf.save('capital-ai-blueprint-beispiel.pdf');
}
export function BlueprintGeneratorPreview() {
  return <BlueprintPreviewSurface onExportPdf={exportWebsitePdf} />;
}
