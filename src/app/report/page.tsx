"use client";

import { IPhoneFrame } from "@/components/IPhoneFrame";
import { PhoneReport } from "@/components/PhoneReport";

export default function ReportPage() {
  return (
    <div className="report-stage">
      <IPhoneFrame>
        <PhoneReport />
      </IPhoneFrame>
    </div>
  );
}
