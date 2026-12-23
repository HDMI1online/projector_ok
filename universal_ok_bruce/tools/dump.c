/* Host tool: prints every code of signals.h as IR timings, using the Flipper
 * firmware's own encoder. One line per code: brand|label|frequency|timings */
#include <stdio.h>
#include <stdlib.h>
#include "infrared.h"
#include "signals.h"

int main(void) {
    for(size_t i = 0; i < PO_SIGNAL_COUNT; i++) {
        const PoSignal* s = &po_signals[i];
        if(s->raw) {
            printf("%s|RAW %u kHz|%u|", po_brands[s->brand], (unsigned)(s->frequency / 1000), (unsigned)s->frequency);
            for(size_t t = 0; t < s->timings_cnt; t++) printf("%s%u", t ? " " : "", (unsigned)s->timings[t]);
        } else {
            printf("%s|%s A:%X C:%X|%u|", po_brands[s->brand], infrared_get_protocol_name(s->protocol),
                   (unsigned)s->address, (unsigned)s->command, (unsigned)infrared_get_protocol_frequency(s->protocol));
            InfraredMessage msg = {.protocol = s->protocol, .address = s->address, .command = s->command};
            InfraredEncoderHandler* enc = infrared_alloc_encoder();
            infrared_reset_encoder(enc, &msg);
            size_t times = infrared_get_protocol_min_repeat_count(s->protocol);
            if(times < 1) times = 1;
            uint32_t duration, pending = 0;
            bool level, last = false, first = true;
            while(times) {
                InfraredStatus st = infrared_encode(enc, &duration, &level);
                if(st == InfraredStatusError) return 1;
                if(st == InfraredStatusDone) times--;
                if(!pending && !level) continue; /* skip leading silence */
                if(pending && level != last) {
                    printf("%s%u", first ? "" : " ", (unsigned)pending);
                    first = false;
                    pending = 0;
                }
                pending += duration;
                last = level;
            }
            if(pending && last) printf(" %u", (unsigned)pending);
            infrared_free_encoder(enc);
        }
        printf("\n");
    }
    printf("#%u %u\n", (unsigned)po_categories[0].end, (unsigned)PO_SIGNAL_COUNT);
    return 0;
}
