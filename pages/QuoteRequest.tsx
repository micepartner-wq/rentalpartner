import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle, FileText, Loader2, Trash2 } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Container } from "../components/ui/Container";
import { useAuth } from "../src/context/AuthContext";
import { createBooking } from "../src/api/bookingApi";
import { getQuickQuoteProductId } from "../src/api/productApi";
import { createNotification } from "../src/api/notificationApi";
import { sendQuoteRequestNotificationEmail } from "../src/api/quoteEmailApi";
import { QuoteCartItem, getQuoteCartItems, removeQuoteCartItem, setQuoteCartItems } from "../src/utils/quoteCart";
import { usePriceDisplay } from "../src/context/PriceDisplayContext";
import { getPublicPriceClassName, getPublicPriceText, INQUIRY_PRICE_TEXT_CLASS } from "../src/utils/priceDisplay";
import { buildBookingRequestNote } from "../src/utils/bookingRequestDetails";
import { getCategories } from "../src/api/categoryApi";
import { QUICK_QUOTE_ETC, buildQuickCategoryOptions, buildQuickExtraRequest, buildQuickItemName } from "../src/utils/quickQuote";

const SITE_TYPE_OPTIONS = [
  "사무실",
  "전시장",
  "행사장",
  "학교",
  "공공기관",
  "기타",
] as const;

const REFERRAL_OPTIONS = ["네이버", "구글", "블로그", "지인", "기타"] as const;

const ELEVATOR_OPTIONS = [
  { value: "yes", label: "있음" },
  { value: "no", label: "없음" },
  { value: "unknown", label: "모름" },
] as const;

const toLocalDateInputValue = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const todayString = () => toLocalDateInputValue(new Date());

const nextWeekString = () => {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return toLocalDateInputValue(date);
};

const getOptionSummaryText = (item: QuoteCartItem) => {
  if (item.selected_options.length === 0) return null;

  const [primaryOption] = item.selected_options;
  const primaryOptionText =
    primaryOption.quantity > 1
      ? `${primaryOption.name} ${primaryOption.quantity}개`
      : primaryOption.name;
  const remainingCount = item.selected_options.length - 1;

  return remainingCount > 0
    ? `${primaryOptionText} 외 ${remainingCount}개`
    : primaryOptionText;
};

export const QuoteRequestPage: React.FC = () => {
  const { user, userProfile } = useAuth();
  const { mode: priceDisplayMode, loading: priceDisplayLoading } = usePriceDisplay();
  const [items, setItems] = useState<QuoteCartItem[]>([]);
  const [startDate, setStartDate] = useState(todayString());
  const [endDate, setEndDate] = useState(nextWeekString());
  const [customerName, setCustomerName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [installationPlace, setInstallationPlace] = useState("");
  const [siteType, setSiteType] = useState<(typeof SITE_TYPE_OPTIONS)[number]>("사무실");
  const [referralSource, setReferralSource] = useState<string>("");
  const [referralEtc, setReferralEtc] = useState("");
  const [elevatorType, setElevatorType] = useState<(typeof ELEVATOR_OPTIONS)[number]["value"]>("unknown");
  const [requestNote, setRequestNote] = useState("");
  const [quickNeeds, setQuickNeeds] = useState("");
  const [categoryOptions, setCategoryOptions] = useState(() => buildQuickCategoryOptions([]));
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [cartLoaded, setCartLoaded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  const getErrorClass = (val: string) => hasAttemptedSubmit && !val.trim() ? "border-red-500 bg-red-50" : "border-slate-300";

  useEffect(() => {
    const cartItems = getQuoteCartItems();
    setItems(cartItems.filter((item) => item.selected));
    setCartLoaded(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // 분류를 못 불러와도 "기타"를 골라 접수할 수 있다.
    getCategories()
      .then((categories) => { if (!cancelled) setCategoryOptions(buildQuickCategoryOptions(categories)); })
      .catch((error) => console.error("Failed to load categories for quick quote", error));
    return () => { cancelled = true; };
  }, []);

  // 고른 순서가 아니라 화면에 보이는 순서로 정리한다.
  const orderedCategories = categoryOptions.map((option) => option.name).filter((name) => selectedCategories.includes(name));
  // 직접 입력 칸은 "기타"를 골랐을 때만 보이고, 보일 때만 접수에 담는다.
  const etcSelected = selectedCategories.includes(QUICK_QUOTE_ETC);
  const toggleCategory = (name: string) =>
    setSelectedCategories((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]));

  useEffect(() => {
    if (userProfile?.name) {
      setCustomerName((prev) => prev || userProfile.name);
    }
    if (userProfile?.company_name) {
      setCompanyName((prev) => prev || userProfile.company_name);
    }
    if (userProfile?.phone) {
      setContactPhone((prev) => prev || userProfile.phone);
    }
    if (userProfile?.email || user?.email) {
      setCustomerEmail((prev) => prev || userProfile?.email || user?.email || "");
    }
  }, [user, userProfile]);

  const selectedTotal = useMemo(
    () => items.reduce((sum, item) => sum + item.total_price, 0),
    [items],
  );
  const totalQuantity = useMemo(
    () => items.reduce((sum, item) => sum + (item.product_quantity || 1), 0),
    [items],
  );

  // 요청 목록에서 상품을 삭제한다(장바구니에서도 삭제). 모두 삭제하면 빠른 견적 문의 화면으로 바뀐다.
  const handleRemoveItem = (item: QuoteCartItem) => {
    if (isSubmitting || !window.confirm(`"${item.product_name}" 상품을 삭제할까요?`)) return;
    setItems(removeQuoteCartItem(item.cart_item_id).filter((cartItem) => cartItem.selected));
  };

  // 장바구니가 비어 있으면 상품을 고르지 않고 필요한 장비를 직접 적어 빠르게 견적을 요청하는 모드다.
  const quickMode = items.length === 0;

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setHasAttemptedSubmit(true);

    if (quickMode && orderedCategories.length === 0) {
      alert("필요한 품목을 하나 이상 선택해 주세요.");
      return;
    }
    if (
      !startDate ||
      !endDate ||
      !customerName.trim() ||
      !companyName.trim() ||
      !contactPhone.trim() ||
      !customerEmail.trim() ||
      !installationPlace.trim() ||
      !referralSource ||
      (referralSource === "기타" && !referralEtc.trim())
    ) {
      alert("필수 입력 항목(고객명, 회사명, 연락처, 이메일, 사용 기간, 설치 장소, 유입경로)을 확인해 주세요.");
      return;
    }
    if (new Date(startDate) > new Date(endDate)) {
      alert("사용 종료일은 시작일보다 빠를 수 없습니다.");
      return;
    }

    setIsSubmitting(true);
    try {
      const bookingUserId =
        user?.uid || `guest:${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
      const elevatorLabel =
        ELEVATOR_OPTIONS.find((option) => option.value === elevatorType)?.label || elevatorType;
      const quickProductId = quickMode ? await getQuickQuoteProductId() : null;
      const booking = await createBooking({
        product_id: quickMode ? quickProductId! : items[0].product_id,
        user_id: bookingUserId,
        user_email: customerEmail.trim(),
        start_date: startDate,
        end_date: endDate,
        total_price: selectedTotal,
        status: "pending",
        selected_options: [],
        basic_components: [],
        quote_items: quickMode ? [{
          product_id: quickProductId!,
          product_name: buildQuickItemName(orderedCategories),
          product_quantity: 1,
          unit_price: 0,
          total_price: 0,
          selected_options: [],
          basic_components: [],
        }] : items.map((item) => ({
          product_id: item.product_id,
          product_name: item.product_name,
          product_image_url: item.product_image_url,
          product_quantity: item.product_quantity || 1,
          unit_price: Math.round(item.total_price / Math.max(item.product_quantity || 1, 1)),
          total_price: item.total_price,
          selected_options: item.selected_options,
          basic_components: item.basic_components,
        })),
        usage_period: `${startDate} ~ ${endDate}`,
        installation_place: installationPlace.trim(),
        request_note: buildBookingRequestNote({
          customer: {
            customerName,
            companyName,
            contactPhone,
            customerEmail,
          },
          site: {
            siteType,
            elevatorLabel,
            referralSource: referralSource === "기타" ? `기타 - ${referralEtc.trim()}` : referralSource,
          },
          extraRequest: quickMode
            ? buildQuickExtraRequest(orderedCategories, etcSelected ? quickNeeds : "", requestNote)
            : requestNote,
        }),
      });

      if (booking.id) {
        try {
          await sendQuoteRequestNotificationEmail(booking.id);
        } catch (error) {
          console.error("Failed to send quote request email", error);
        }
      }

      if (user) {
        await createNotification(
          user.uid,
          "견적 요청 완료",
          quickMode ? "상품 미지정 빠른 견적 요청이 접수되었습니다." : `${items.length}개 상품의 견적 요청이 접수되었습니다.`,
          "info",
          "/mypage",
        );
      }

      if (!quickMode) {
        const requestedIds = new Set(items.map((item) => item.cart_item_id));
        setQuoteCartItems(getQuoteCartItems().filter((item) => !requestedIds.has(item.cart_item_id)));
      }
      setCompleted(true);
    } catch (error) {
      console.error("Failed to submit quote request", error);
      alert("견적 요청 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!cartLoaded) return <div className="min-h-screen bg-slate-50" />;

  if (completed) {
    return (
      <div className="min-h-screen bg-slate-50 py-10">
        <Helmet>
          <title>견적 요청 완료 | 렌탈파트너</title>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        <Container>
          <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <CheckCircle className="mx-auto text-[#001E45]" size={40} />
            <h1 className="mt-4 text-2xl font-semibold text-slate-900">견적 요청이 접수되었습니다.</h1>
            <p className="mt-2 text-sm text-slate-500">
              입력하신 연락처와 이메일 기준으로 담당자가 확인 후 안내드립니다.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              {user ? (
                <Link to="/mypage" className="rounded-xl bg-[#001E45] px-5 py-3 text-sm font-semibold text-white">
                  마이페이지 이동
                </Link>
              ) : (
                <Link to="/" className="rounded-xl bg-[#001E45] px-5 py-3 text-sm font-semibold text-white">
                  홈으로 이동
                </Link>
              )}
              <Link to="/products" className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700">
                상품 더 보기
              </Link>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pt-10 pb-28 md:pb-10">
      <Helmet>
        <title>견적 요청 정보 입력 | 렌탈파트너</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <Container>
        {/* PC에서는 상세 정보 카드가 제목 줄 높이부터 시작하도록 한 격자에 놓는다(휴대폰은 제목 → 왼쪽 카드 → 상세 정보 순서). */}
        <div className="mx-auto grid max-w-7xl gap-y-4 lg:grid-cols-[1fr_480px] lg:grid-rows-[auto_1fr] lg:gap-x-10">
          <div className="mb-2 lg:col-start-1 lg:row-start-1">
            <Link to={quickMode ? "/products" : "/quote-cart"} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-[#001E45]">
              <ArrowLeft size={16} /> {quickMode ? "상품 둘러보기" : "장바구니로 돌아가기"}
            </Link>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
              <FileText size={24} /> {quickMode ? "빠른 견적 문의" : "견적 요청 정보 입력"}
            </h1>
            {quickMode && <p className="mt-2 text-sm text-slate-500">상품을 고르지 않아도 괜찮아요. 필요한 품목만 선택해 주시면 담당자가 확인해서 안내드립니다.</p>}
          </div>

          {(
            <div className="contents">
              {quickMode ? (
              <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5 lg:col-start-1 lg:row-start-2 lg:self-start">
                <fieldset>
                  <legend className="text-lg font-semibold text-slate-900">어떤 품목이 필요하세요? <span className="text-red-500">*</span></legend>
                  <p className="mt-1 text-xs text-slate-500">여러 개 선택할 수 있어요.</p>
                  <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2">
                    {categoryOptions.map((option) => {
                      const checked = selectedCategories.includes(option.name);
                      const tone = checked
                        ? "border-[#001E45] bg-[#001E45] text-white"
                        : hasAttemptedSubmit && selectedCategories.length === 0
                          ? "border-red-300 bg-red-50 text-slate-800"
                          : "border-slate-200 bg-white text-slate-800 hover:border-slate-400";
                      return (
                        <label key={option.name} className={`relative flex min-h-[76px] cursor-pointer flex-col justify-center rounded-xl border px-3 py-3 transition-colors focus-within:ring-2 focus-within:ring-[#001E45]/40 ${tone}`}>
                          <input type="checkbox" checked={checked} onChange={() => toggleCategory(option.name)} className="sr-only" />
                          <span className="flex items-center justify-between gap-2">
                            <span className="break-keep text-sm font-semibold">{option.name}</span>
                            {checked ? <CheckCircle size={16} className="shrink-0" aria-hidden="true" /> : null}
                          </span>
                          {option.hint ? <span className={`mt-1 break-keep text-[11px] leading-4 ${checked ? "text-white/70" : "text-slate-400"}`}>{option.hint}</span> : null}
                        </label>
                      );
                    })}
                  </div>
                  {hasAttemptedSubmit && selectedCategories.length === 0 && <p className="mt-1 text-xs text-red-500">필요한 품목을 선택해주세요.</p>}
                </fieldset>

                {etcSelected && (
                <label className="mt-6 block">
                  <span className="text-sm font-semibold text-slate-900">필요한 장비와 수량 <span className="font-normal text-slate-400">(선택)</span></span>
                  <span className="mt-1 block text-xs text-slate-500">아시는 만큼만 적어 주세요. 비워 두셔도 됩니다.</span>
                  <textarea
                    value={quickNeeds}
                    onChange={(e) => setQuickNeeds(e.target.value)}
                    rows={7}
                    placeholder={"예)\n노트북 20대, 모니터 20대\n책상/의자 20세트, A3 복합기 1대\n3일간 행사장 설치, 철거 포함"}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-6"
                  />
                </label>
                )}
                <p className="mt-4 text-xs text-slate-500">상품을 직접 고르고 싶다면 <Link to="/products" className="font-semibold text-[#001E45] underline">상품 둘러보기</Link>에서 담아 견적을 요청할 수도 있어요.</p>
              </section>
              ) : (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-start-1 lg:row-start-2 lg:self-start">
                <h2 className="mb-4 text-lg font-semibold text-slate-900">요청 상품</h2>
                <div className="space-y-3">
                  {items.map((item) => {
                    const optionSummaryText = getOptionSummaryText(item);

                    return (
                      <div key={item.cart_item_id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                          {item.product_image_url ? (
                            <img src={item.product_image_url} alt={item.product_name} className="h-full w-full object-cover" />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">{item.product_name}</p>
                          <div className="mt-1 text-xs text-slate-500 sm:flex sm:flex-wrap sm:items-center sm:gap-1">
                            <span>{`수량 ${item.product_quantity || 1}개`}</span>
                            {optionSummaryText ? (
                              <>
                                <span className="hidden text-slate-300 sm:inline">·</span>
                                <span className="block min-w-0 break-words text-slate-600 sm:inline">
                                  {optionSummaryText}
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <div className={getPublicPriceClassName({
                          mode: priceDisplayMode,
                          loading: priceDisplayLoading,
                          visibleClass: "shrink-0 text-sm font-semibold text-rose-600",
                          hiddenClass: INQUIRY_PRICE_TEXT_CLASS,
                        })}>
                          {getPublicPriceText({ amount: item.total_price, mode: priceDisplayMode, loading: priceDisplayLoading })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item)}
                          aria-label={`${item.product_name} 삭제`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-500"
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
              )}

              <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-6">
                <h2 className="mb-4 text-lg font-semibold text-slate-900">상세 정보</h2>
                <div className="space-y-4">
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700">사용 기간</span>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={`w-full rounded-lg border px-3 py-2 text-sm ${hasAttemptedSubmit && !startDate ? 'border-red-500 bg-red-50' : 'border-slate-300'}`} />
                      <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={`w-full rounded-lg border px-3 py-2 text-sm ${hasAttemptedSubmit && !endDate ? 'border-red-500 bg-red-50' : 'border-slate-300'}`} />
                    </div>
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-slate-700">고객명 <span className="text-red-500">*</span></span>
                      <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="예: 홍길동" className={`mt-2 w-full rounded-lg border px-3 py-2 text-sm ${getErrorClass(customerName)}`} />
                      {hasAttemptedSubmit && !customerName.trim() && <p className="mt-1 text-xs text-red-500">고객명을 입력해주세요.</p>}
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-slate-700">연락처 <span className="text-red-500">*</span></span>
                      <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="예: 010-1234-5678" className={`mt-2 w-full rounded-lg border px-3 py-2 text-sm ${getErrorClass(contactPhone)}`} />
                      {hasAttemptedSubmit && !contactPhone.trim() && <p className="mt-1 text-xs text-red-500">연락처를 입력해주세요.</p>}
                    </label>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-slate-700">회사명/업체명 <span className="text-red-500">*</span></span>
                      <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="예: 휴먼파트너" className={`mt-2 w-full rounded-lg border px-3 py-2 text-sm ${getErrorClass(companyName)}`} />
                      {hasAttemptedSubmit && !companyName.trim() && <p className="mt-1 text-xs text-red-500">회사명을 입력해주세요.</p>}
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-slate-700">이메일 <span className="text-red-500">*</span></span>
                      <input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="예: hello@example.com" className={`mt-2 w-full rounded-lg border px-3 py-2 text-sm ${getErrorClass(customerEmail)}`} />
                      {hasAttemptedSubmit && !customerEmail.trim() && <p className="mt-1 text-xs text-red-500">이메일을 입력해주세요.</p>}
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700">설치 장소 <span className="text-red-500">*</span></span>
                    <input value={installationPlace} onChange={(e) => setInstallationPlace(e.target.value)} placeholder="예: 대전 대덕구 대화로106번길 66, 펜타플렉스 705호" className={`mt-2 w-full rounded-lg border px-3 py-2 text-sm ${getErrorClass(installationPlace)}`} />
                    {hasAttemptedSubmit && !installationPlace.trim() && <p className="mt-1 text-xs text-red-500">설치 장소를 입력해주세요.</p>}
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-slate-700">현장 유형</span>
                      <select value={siteType} onChange={(e) => setSiteType(e.target.value as (typeof SITE_TYPE_OPTIONS)[number])} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                        {SITE_TYPE_OPTIONS.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-slate-700">엘리베이터 여부</span>
                      <select value={elevatorType} onChange={(e) => setElevatorType(e.target.value as (typeof ELEVATOR_OPTIONS)[number]["value"])} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                        {ELEVATOR_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <fieldset>
                    <legend className="text-sm font-medium text-slate-700">유입경로 <span className="text-red-500">*</span></legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {REFERRAL_OPTIONS.map((option) => (
                        <label key={option} className={`cursor-pointer rounded-full border px-4 py-2 text-sm transition-colors ${referralSource === option ? "border-[#001E45] bg-[#001E45] font-semibold text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"}`}>
                          <input type="radio" name="referralSource" value={option} checked={referralSource === option} onChange={() => setReferralSource(option)} className="sr-only" />
                          {option}
                        </label>
                      ))}
                    </div>
                    {referralSource === "기타" && (
                      <input value={referralEtc} onChange={(e) => setReferralEtc(e.target.value)} maxLength={50} placeholder="어떻게 알게 되셨는지 적어 주세요." className={`mt-2 w-full rounded-lg border px-3 py-2 text-sm ${getErrorClass(referralEtc)}`} />
                    )}
                    {hasAttemptedSubmit && !referralSource && <p className="mt-1 text-xs text-red-500">유입경로를 선택해주세요.</p>}
                    {hasAttemptedSubmit && referralSource === "기타" && !referralEtc.trim() && <p className="mt-1 text-xs text-red-500">기타 내용을 입력해주세요.</p>}
                  </fieldset>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700">추가 요청사항</span>
                    <textarea value={requestNote} onChange={(e) => setRequestNote(e.target.value)} rows={5} placeholder="반입 시간 제한, 주차 가능 여부, 희망 연락 시간 등을 입력해 주세요." className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                </div>
                {quickMode ? (
                  <p className="mt-6 border-t border-slate-100 pt-4 text-sm text-slate-500">상품은 담당자가 확인 후 견적서로 안내해 드립니다.</p>
                ) : (
                <div className="mt-6 border-t border-slate-100 pt-4">
                  <div className="mb-2 flex items-center justify-between text-sm text-slate-500">
                    <span>상품 {items.length}종 / 총 수량 {totalQuantity}개</span>
                    <span>선택 상품 합계</span>
                  </div>
                  <div className={getPublicPriceClassName({
                    mode: priceDisplayMode,
                    loading: priceDisplayLoading,
                    visibleClass: "text-right text-xl font-semibold text-[#001E45]",
                    hiddenClass: `${INQUIRY_PRICE_TEXT_CLASS} text-right`,
                  })}>
                    {getPublicPriceText({ amount: selectedTotal, mode: priceDisplayMode, loading: priceDisplayLoading })}
                  </div>
                </div>
                )}
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="mt-5 h-12 w-full rounded-xl bg-[#001E45] font-semibold text-white hover:bg-[#002D66] disabled:bg-slate-300"
                >
                  {isSubmitting ? <Loader2 className="mx-auto animate-spin" size={20} /> : (quickMode ? "빠른 견적 요청하기" : "견적 요청 완료")}
                </button>
              </aside>
            </div>
          )}
        </div>
      </Container>
    </div>
  );
};
