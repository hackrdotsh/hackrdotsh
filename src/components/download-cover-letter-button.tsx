"use client";

import { Button } from "@hackr/design/ui/button";
import { FileDown } from "lucide-react";
import { useCallback } from "react";
import { generateCoverLetterPDF } from "~/lib/generate-cover-letter-pdf";

interface DownloadCoverLetterButtonProps {
  content: string;
  jobTitle?: string;
  company?: string;
}

export const DownloadCoverLetterButton = ({
  content,
  jobTitle,
  company,
}: DownloadCoverLetterButtonProps) => {
  const handleClick = useCallback(async () => {
    const doc = await generateCoverLetterPDF({ content, jobTitle, company });
    const parts = ["Mohammad_Al-Ahdal"];
    if (company) parts.push(company.replace(/\s+/g, "_"));
    if (jobTitle) parts.push(jobTitle.replace(/\s+/g, "_"));
    parts.push("CoverLetter");
    doc.save(`${parts.join("_")}.pdf`);
  }, [content, jobTitle, company]);

  return (
    <Button
      onClick={handleClick}
      aria-label="Download cover letter as PDF"
      variant="secondary"
      size="sm"
      disabled={!content}
    >
      <FileDown />
      PDF
    </Button>
  );
};
