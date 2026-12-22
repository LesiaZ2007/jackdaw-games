# Chess

**Look.** A quiet red tile floor surrounds limestone and clay checks. Ivory and walnut figures stand on the board and in the capture trays. Brackets mark the last move. At mate an underline marks the trapped king.

**Rules.** Standard chess and Chess960 support castling, en passant, promotion, stalemate, threefold repetition, the fifty-move rule and insufficient material. In Chess960 move the king onto its rook to castle. They finish on g and f or c and d, even if one already occupies its destination.

**Clocks.** No clock is the default. Bullet 1+0, Blitz 3+2, Blitz 5+0, Rapid 10+5 and Classical 30+0 give minutes per player plus seconds per move. Each side gets its opening move free and earns the increment. The clock keeps running during draw offers. A flag loses unless the opponent lacks mating material. Only untimed games allow an agreed takeback.

**Bots.** A depth-limited search with a node ceiling, so a move never costs more than a few milliseconds of server time. Easy sees one move ahead.
