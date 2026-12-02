export interface BookingCustomerInfo {
  customerName: string;
  companyName: string;
  contactPhone: string;
  customerEmail: string;
}

export interface BookingSiteInfo {
  siteType: string;
  elevatorLabel: string;
  referralSource?: string;
}

export interface BookingRequestDetails {
  customer: BookingCustomerInfo;
  site: BookingSiteInfo;
  extraRequest: string;
}

const SECTION_HEADER_REGEX = /^\[(.+)\]$/;

const normalizeValue = (value: string) => value.trim();

export const buildBookingRequestNote = ({
  customer,
  site,
  extraRequest,
}: BookingRequestDetails) => {
  const lines = [
    `[고객 정보]`,
    `고객명: ${customer.customerName.trim()}`,
    `회사명: ${customer.companyName.trim()}`,
    `연락처: ${customer.contactPhone.trim()}`,
    `이메일: ${customer.customerEmail.trim()}`,
    ``,
    `[현장 정보]`,
    `현장 유형: ${site.siteType.trim()}`,
    `엘리베이터 여부: ${site.elevatorLabel.trim()}`,
  ];

  if (site.referralSource?.trim()) {
    lines.push(`유입경로: ${site.referralSource.trim()}`);
  }

  if (extraRequest.trim()) {
    // "[...]"만 있는 줄은 읽는 쪽(관리자·메일 서버)이 새 구역 제목으로 보고 그 아래를 버린다.
    // 고객이 쓴 글이 사라지지 않도록 앞에 점을 붙여 저장한다.
    const safeExtra = extraRequest
      .trim()
      .split(/\r?\n/)
      .map((line) => (SECTION_HEADER_REGEX.test(line.trim()) ? `· ${line.trim()}` : line))
      .join("\n");
    lines.push("", `[추가 요청사항]`, safeExtra);
  }

  return lines.join("\n");
};

export const parseBookingRequestNote = (
  rawNote?: string,
): BookingRequestDetails => {
  const parsed: BookingRequestDetails = {
    customer: {
      customerName: "",
      companyName: "",
      contactPhone: "",
      customerEmail: "",
    },
    site: {
      siteType: "",
      elevatorLabel: "",
      referralSource: "",
    },
    extraRequest: "",
  };

  if (!rawNote?.trim()) {
    return parsed;
  }

  let currentSection = "";
  const extraRequestLines: string[] = [];

  rawNote.split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      if (currentSection === "추가 요청사항" && extraRequestLines.length > 0) {
        extraRequestLines.push("");
      }
      return;
    }

    const sectionMatch = line.match(SECTION_HEADER_REGEX);
    if (sectionMatch) {
      currentSection = sectionMatch[1];
      return;
    }

    if (currentSection === "추가 요청사항") {
      extraRequestLines.push(rawLine.trimEnd());
      return;
    }

    const separatorIndex = line.indexOf(":");
    if (separatorIndex < 0) return;

    const key = normalizeValue(line.slice(0, separatorIndex));
    const value = normalizeValue(line.slice(separatorIndex + 1));

    if (currentSection === "고객 정보") {
      if (key === "고객명") parsed.customer.customerName = value;
      if (key === "회사명") parsed.customer.companyName = value;
      if (key === "연락처") parsed.customer.contactPhone = value;
      if (key === "이메일") parsed.customer.customerEmail = value;
      return;
    }

    if (currentSection === "현장 정보") {
      if (key === "현장 유형") parsed.site.siteType = value;
      if (key === "엘리베이터 여부") parsed.site.elevatorLabel = value;
      if (key === "유입경로") parsed.site.referralSource = value;
    }
  });

  parsed.extraRequest = extraRequestLines.join("\n").trim();
  return parsed;
};
