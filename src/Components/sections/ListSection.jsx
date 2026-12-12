import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";

// Unwrap and intelligently parse list item data
const parseListItem = (item) => {
  if (!item) return { title: "", description: "" };

  let title = "";
  let description = "";

  if (typeof item === "string") {
    description = item.trim();
  } else if (typeof item === "object") {
    title = item.label || item.title || item.name || item.heading || "";
    let descVal =
      item.description || item.desc || item.text || item.content || item.value || "";
    while (descVal && typeof descVal === "object") {
      descVal = descVal.text || descVal.description || descVal.content || "";
    }
    description = String(descVal || "").trim();
  }

  // If title is missing but description has multiple lines or a colon separator, parse it
  if (!title && description) {
    if (description.includes("\n")) {
      const parts = description.split("\n").map((s) => s.trim()).filter(Boolean);
      title = parts[0];
      description = parts.slice(1).join(" ");
    } else if (description.includes(" : ")) {
      const parts = description.split(" : ");
      title = parts[0].trim();
      description = parts.slice(1).join(" : ").trim();
    }
  }

  return {
    title: String(title || "").trim(),
    description: String(description || "").trim(),
  };
};

const ListSection = ({ section }) => {
  const items = section.items || [];
  if (items.length === 0) return null;

  const parsedItems = items
    .map(parseListItem)
    .filter((item) => item.title || item.description);

  if (parsedItems.length === 0) return null;

  const isEditorial = section.layout === "editorial";
  const isSingleItem = parsedItems.length === 1;
  const hasPairedContent = parsedItems.some(
    (item) =>
      Boolean(item.title) &&
      Boolean(item.description) &&
      item.description.trim() !== item.title.trim()
  );

  const eyebrow =
    section.eyebrow !== undefined
      ? section.eyebrow
      : "Highlights & Values";

  const subtitle = section.subtitle || section.subheading;

  return (
    <Reveal>
      <section className="pt-12 md:pt-16 border-t border-[#E6DED3]">
        {/* Section Heading & Subtitle */}
        {(section.title || eyebrow || subtitle) && (
          <SectionHeading
            eyebrow={eyebrow}
            title={section.title}
            subtitle={subtitle}
          />
        )}

        {/* Section Layout Rendering */}
        {isEditorial ? (
          /* =====================================================
             TWO-COLUMN EDITORIAL LIST (Open top-ruled columns, no boxes)
          ====================================================== */
          <ul
            role="list"
            className={`list-none p-0 m-0 grid grid-cols-1 ${
              isSingleItem ? "max-w-3xl gap-y-6" : "md:grid-cols-2 gap-x-10 gap-y-8"
            }`}
          >
            {parsedItems.map((item, i) => {
              const hasTitle = Boolean(item.title);
              const hasDescription =
                Boolean(item.description) &&
                item.description.trim() !== item.title.trim();

              return (
                <li
                  key={i}
                  className="border-t border-[#2A2623]/20 pt-4 min-w-0"
                >
                  {hasTitle ? (
                    <>
                      <h3 className="font-['Fraunces'] text-[1.125rem] sm:text-[1.25rem] font-medium leading-[1.35] tracking-[-0.01em] text-[#2A2623] break-words [text-wrap:balance]">
                        {item.title}
                      </h3>
                      {hasDescription && (
                        <p className="mt-2 font-['Inter'] text-[0.9375rem] leading-[1.65] text-[#5C554C] max-w-[60ch] break-words [text-wrap:pretty]">
                          {item.description}
                        </p>
                      )}
                    </>
                  ) : item.description ? (
                    <p className="font-['Inter'] text-[1rem] leading-[1.65] text-[#2A2623] max-w-[60ch] break-words [text-wrap:pretty]">
                      {item.description}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : hasPairedContent ? (
          /* =====================================================
             PROSPECTUS SPLIT LEDGER (Left title, right detail)
          ====================================================== */
          <ul
            role="list"
            className="list-none p-0 m-0 border-t border-[#2A2623]/25 border-b border-[#E6DED3] divide-y divide-[#E6DED3]"
          >
            {parsedItems.map((item, i) => {
              const hasTitle = Boolean(item.title);
              const hasDescription =
                Boolean(item.description) &&
                item.description.trim() !== item.title.trim();

              return (
                <li
                  key={i}
                  className="py-5 sm:py-6 grid grid-cols-1 md:grid-cols-12 gap-1.5 md:gap-8 items-baseline min-w-0"
                >
                  <div className="md:col-span-4 min-w-0">
                    {hasTitle && (
                      <h3 className="font-['Fraunces'] text-[1.125rem] sm:text-[1.1875rem] font-medium leading-[1.35] tracking-[-0.01em] text-[#2A2623] break-words [text-wrap:balance]">
                        {item.title}
                      </h3>
                    )}
                  </div>

                  {(hasDescription || (!hasTitle && item.description)) && (
                    <div className="md:col-span-8 min-w-0">
                      <p className="font-['Inter'] text-[0.9375rem] sm:text-[1rem] leading-[1.65] text-[#5C554C] max-w-[62ch] break-words [text-wrap:pretty]">
                        {item.description}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          /* =====================================================
             CLEAN RULED BULLET LIST (Single-statement items)
          ====================================================== */
          <ul
            role="list"
            className="list-none p-0 m-0 max-w-3xl border-t border-[#2A2623]/25 border-b border-[#E6DED3] divide-y divide-[#E6DED3]"
          >
            {parsedItems.map((item, i) => {
              const text = item.title || item.description;
              return (
                <li
                  key={i}
                  className="py-4 flex items-baseline gap-3.5 min-w-0"
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#8A6B3F] shrink-0 self-start mt-[0.55em]"
                  />
                  <p className="flex-1 min-w-0 font-['Inter'] text-[1rem] sm:text-[1.0625rem] leading-[1.6] text-[#2A2623] max-w-[65ch] break-words [text-wrap:pretty]">
                    {text}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Reveal>
  );
};

export default ListSection;

