const bubbles = [
  {
    type: 'customer' as const,
    text: "Hi, I'd like to order a large pepperoni pizza for delivery.",
    delay: 'delay-100',
    position: 'top-8 -left-4 md:-left-16',
    rotate: '-rotate-2',
  },
  {
    type: 'ai' as const,
    text: "Sure! One large pepperoni pizza. Would you like any drinks with that?",
    delay: 'delay-300',
    position: 'top-1/2 -right-4 md:-right-12 -translate-y-1/2',
    rotate: 'rotate-1',
  },
  {
    type: 'ai' as const,
    text: "Your total is $24.99. It'll be ready in 25 minutes!",
    delay: 'delay-500',
    position: 'bottom-16 -left-4 md:-left-14',
    rotate: '-rotate-1',
  },
];

export function FloatingChatBubbles() {
  return (
    <>
      {bubbles.map((bubble, i) => (
        <div
          key={i}
          className={`absolute ${bubble.position} ${bubble.rotate} z-10 max-w-[200px] md:max-w-[220px] animate-float ${bubble.delay}`}
        >
          <div
            className={`rounded-2xl px-3 py-2.5 text-xs leading-snug shadow-natural border ${
              bubble.type === 'customer'
                ? 'bg-amber-100 border-amber-200 text-amber-900'
                : 'bg-white border-border text-foreground'
            }`}
          >
            {bubble.type === 'ai' && (
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-3 h-3 rounded-full gradient-primary" />
                <span className="text-[10px] font-semibold text-primary">RetroActive AI</span>
              </div>
            )}
            {bubble.type === 'customer' && (
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-3 h-3 rounded-full bg-amber-400" />
                <span className="text-[10px] font-semibold text-amber-700">Customer</span>
              </div>
            )}
            <p>{bubble.text}</p>
          </div>
          {/* Tail */}
          <div
            className={`absolute w-2 h-2 ${
              bubble.type === 'customer'
                ? 'bg-amber-100 -bottom-1 left-4 rotate-45 border-r border-b border-amber-200'
                : 'bg-white -bottom-1 left-4 rotate-45 border-r border-b border-border'
            }`}
          />
        </div>
      ))}
    </>
  );
}
