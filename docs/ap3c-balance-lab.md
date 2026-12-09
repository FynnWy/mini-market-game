# AP3C balancing lab: frozen markets and early automation (economy revision 2, §14)

Written by `tests/ap3c-balance-lab.test.ts` on the production engine (see docs/AP3C_GROWING_DEMAND.md §14.8). Bot markets at 20, 60 and 240 min are loaded as saves and measured without purchases; one factor changes per variant.

## Departments at equal levels (one seller, primary product)

| Department | q1, speed 8: price · s/item · items/min · $/min | q25, speed 16: price · s/item · items/min · $/min | q100, speed 28: price · s/item · items/min · $/min | q300, speed 44: price · s/item · items/min · $/min | q500, speed 60: price · s/item · items/min · $/min |
| ---------- | ----------------------------------------------: | ------------------------------------------------: | -------------------------------------------------: | -------------------------------------------------: | -------------------------------------------------: |
| tomato     |                           $5 · 1.91 · 31 · $157 |                          $116 · 1.34 · 45 · $5.2K |                        $3.3K · 0.79 · 76 · $252.1K |                     $155.6K · 0.39 · 153 · $23.82M |                     $4.13M · 0.35 · 171 · $707.79M |
| egg        |                           $7 · 2.35 · 26 · $179 |                          $162 · 1.65 · 36 · $5.9K |                        $4.7K · 0.97 · 62 · $286.7K |                     $217.9K · 0.48 · 124 · $27.13M |                     $5.78M · 0.40 · 150 · $867.04M |
| corn       |                          $10 · 2.57 · 23 · $233 |                          $232 · 1.81 · 33 · $7.7K |                        $6.7K · 1.07 · 56 · $374.6K |                     $311.3K · 0.53 · 114 · $35.44M |                       $8.26M · 0.45 · 133 · $1.10B |
| coffee     |                          $12 · 2.94 · 20 · $245 |                          $278 · 2.07 · 29 · $8.1K |                        $8.0K · 1.22 · 49 · $393.1K |                     $373.6K · 0.60 · 100 · $37.17M |                       $9.91M · 0.55 · 109 · $1.08B |
| berry      |                          $11 · 2.94 · 20 · $225 |                          $255 · 2.07 · 29 · $7.4K |                        $7.3K · 1.22 · 49 · $360.4K |                     $342.4K · 0.60 · 100 · $34.07M |                     $9.08M · 0.55 · 109 · $990.90M |
| garden     |                           $8 · 3.23 · 19 · $148 |                          $186 · 2.27 · 26 · $4.9K |                        $5.3K · 1.34 · 45 · $238.3K |                      $249.0K · 0.66 · 90 · $22.54M |                     $6.61M · 0.60 · 100 · $660.60M |
| bakery     |                          $13 · 3.53 · 17 · $221 |                          $302 · 2.48 · 24 · $7.3K |                        $8.7K · 1.46 · 41 · $354.9K |                      $404.7K · 0.72 · 83 · $33.58M |                     $10.73M · 0.65 · 92 · $990.90M |
| dairy      |                          $14 · 3.82 · 16 · $220 |                          $325 · 2.69 · 22 · $7.3K |                        $9.3K · 1.58 · 38 · $353.0K |                      $435.8K · 0.78 · 77 · $33.40M |                     $11.56M · 0.70 · 86 · $990.90M |

Each variant: the frozen market loaded as a save, 60 s to settle, then 4 min measured without purchases. "Staff only": the player does nothing; "player helps": at the till or the longest stand line; "active player": supply and help. Max sellers per stand from curves: 4.

## Frozen market at minute 20

Store: checkout 5, extra lanes 0, carts 7 (bays 24), marketing 5, expansion 3.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |          17 (2) |   2 / 2 |    10 |           $42 |       1.75 |                 34.3 |                  $1.4K |
| egg        |           5 (1) |   1 / 2 |     3 |           $13 |       2.93 |                 20.5 |                   $266 |
| corn       |           7 (1) |   1 / 2 |     6 |           $22 |       2.81 |                 21.4 |                   $470 |
| coffee     |          13 (2) |   1 / 2 |     1 |           $82 |       4.00 |                 15.0 |                  $1.2K |
| berry      |          15 (2) |   1 / 2 |     1 |           $84 |       4.00 |                 15.0 |                  $1.3K |
| garden     |           1 (1) |   1 / 2 |     1 |            $8 |       4.40 |                 13.6 |                   $109 |
| bakery     |           1 (1) |   1 / 2 |     1 |           $13 |       4.80 |                 12.5 |                   $163 |

| Variant                  | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |                                               Limit | Walkouts |
| ------------------------ | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | --------------------------------------------------: | -------: |
| as frozen, staff only    |       33.0 |       110 |      $7.8K |       $0 |              43.8 (25.3 · 2.1 · 10.0 · 5.2 · 1.2) |                     97 % (13 % · 42 % · 27 % · 15 %) |   10 % |                               1.0 · 81 % · 16 % · 2.5 |      13 · 42 % |                         checkout 57 %, parking 39 % |        0 |
| as frozen, player helps  |       34.8 |       118 |      $8.7K |    $1.9K |               38.8 (25.4 · 0.7 · 8.5 · 3.3 · 0.9) |                     91 % (14 % · 37 % · 24 % · 16 %) |    5 % |                               1.0 · 67 % · 24 % · 1.8 |      13 · 37 % | none 40 %, parking 30 %, checkout 16 %, demand 14 % |        0 |
| as frozen, active player |       34.3 |       115 |      $8.5K |    $1.2K |               40.6 (25.2 · 1.7 · 9.1 · 3.7 · 1.0) |                     92 % (14 % · 39 % · 24 % · 15 %) |    8 % |                               1.0 · 70 % · 22 % · 1.9 |      13 · 38 % |  parking 70 %, none 12 %, demand 10 %, checkout 8 % |        0 |
| 2 lanes, staff only      |       33.8 |       113 |      $8.0K |       $0 |               42.0 (26.1 · 2.2 · 9.9 · 2.6 · 1.2) |                     94 % (13 % · 42 % · 22 % · 16 %) |    8 % |                               2.0 · 44 % · 36 % · 1.2 |      13 · 42 % |                                       parking 100 % |        0 |
| 1 sellers per stand      |       33.3 |       111 |      $7.8K |       $0 |               43.3 (25.0 · 2.5 · 9.9 · 4.6 · 1.2) |                     95 % (13 % · 42 % · 25 % · 15 %) |   11 % |                               1.0 · 81 % · 15 % · 2.3 |      11 · 49 % |                         parking 63 %, checkout 36 % |        0 |
| 2 sellers per stand      |       34.3 |       116 |      $8.3K |       $0 |              41.9 (25.4 · 0.1 · 10.0 · 5.2 · 1.2) |                     95 % (14 % · 39 % · 28 % · 15 %) |    6 % |                               1.0 · 84 % · 14 % · 2.6 |      22 · 26 % |               checkout 79 %, none 12 %, parking 9 % |        0 |
| 3 sellers per stand      |       34.3 |       116 |      $8.3K |       $0 |              42.0 (25.4 · 0.1 · 10.0 · 5.3 · 1.2) |                     96 % (14 % · 39 % · 28 % · 15 %) |    6 % |                               1.0 · 84 % · 14 % · 2.7 |      28 · 20 % |               checkout 80 %, none 10 %, parking 9 % |        0 |
| 4 sellers per stand      |       34.3 |       116 |      $8.3K |       $0 |              42.0 (25.4 · 0.1 · 10.0 · 5.3 · 1.2) |                     96 % (14 % · 39 % · 28 % · 15 %) |    6 % |                               1.0 · 84 % · 14 % · 2.7 |      28 · 20 % |               checkout 80 %, none 10 %, parking 9 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |    Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | ---------: | -----------------: |
| 2 lanes, staff only |         +0.8 |        +$284 | $384.3K | 1353.2 min |          49.51 min |
| 1 sellers per stand |         +0.3 |         +$62 |       – |          – |                  – |
| 2 sellers per stand |         +1.3 |        +$588 |   $3.7K |    6.2 min |           0.47 min |
| 3 sellers per stand |         +1.3 |        +$588 |  $98.7K |  168.0 min |          12.72 min |
| 4 sellers per stand |         +1.3 |        +$588 |  $2.16M | 3673.0 min |         278.03 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 16 % |     0.0 |      25.5 |       $1.8K |                   $462 |
| egg        |     1.0 | 55 % |     0.1 |      13.8 |        $179 |                   $179 |
| corn       |     2.0 | 31 % |     0.0 |      15.3 |        $524 |                   $262 |
| coffee     |     2.0 | 62 % |     0.5 |      20.8 |       $2.3K |                  $1.2K |
| berry      |     2.0 | 58 % |     0.2 |      18.3 |       $2.7K |                  $1.4K |
| garden     |     1.0 | 46 % |     0.0 |       6.5 |         $52 |                    $52 |
| bakery     |     1.0 | 74 % |     0.3 |       9.5 |        $124 |                   $124 |

## Frozen market at minute 60

Store: checkout 6 + 2nd, extra lanes 0, carts 11 (bays 31), marketing 5, expansion 4.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |         130 (6) |   2 / 4 |    10 |         $4.3K |       1.75 |                 34.3 |                $147.0K |
| egg        |          71 (4) |   1 / 3 |     3 |          $840 |       2.93 |                 20.5 |                 $17.2K |
| corn       |         108 (6) |   1 / 4 |     7 |         $7.2K |       2.69 |                 22.3 |                $160.0K |
| coffee     |         130 (6) |   2 / 4 |    12 |        $10.3K |       2.46 |                 24.3 |                $250.5K |
| berry      |         113 (6) |   1 / 4 |     1 |         $8.2K |       4.00 |                 15.0 |                $123.6K |
| garden     |         132 (6) |   4 / 4 |    28 |         $7.0K |       1.34 |                 44.7 |                $311.5K |
| bakery     |         122 (6) |   2 / 4 |    12 |        $10.5K |       2.96 |                 20.3 |                $212.6K |
| dairy      |         106 (6) |   3 / 4 |    24 |         $9.9K |       1.89 |                 31.8 |                $313.1K |

| Variant                            | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |                                Limit | Walkouts |
| ---------------------------------- | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | -----------------------------------: | -------: |
| as frozen, staff only              |       39.5 |       187 |     $2.42M |       $0 |              44.0 (28.2 · 0.9 · 10.7 · 3.0 · 1.3) |                     94 % (13 % · 42 % · 24 % · 15 %) |    5 % |                               2.0 · 53 % · 37 % · 1.8 |      31 · 24 % |              parking 53 %, none 47 % |        0 |
| as frozen, player helps            |       42.0 |       200 |     $2.59M |   $50.7K |               42.2 (27.9 · 0.4 · 9.2 · 3.5 · 1.3) |                     94 % (13 % · 38 % · 27 % · 16 %) |    1 % |                               2.0 · 55 % · 39 % · 2.3 |      31 · 21 % |                           none 100 % |        0 |
| as frozen, active player           |       41.0 |       195 |     $2.54M |    $6.4K |               42.4 (28.0 · 0.4 · 9.2 · 3.5 · 1.3) |                     93 % (13 % · 38 % · 26 % · 16 %) |    2 % |                               2.0 · 55 % · 39 % · 2.3 |      31 · 21 % |              none 89 %, parking 11 % |        0 |
| 3 lanes, staff only                |       39.8 |       187 |     $2.41M |       $0 |              42.6 (28.0 · 0.9 · 10.6 · 1.9 · 1.3) |                     91 % (13 % · 41 % · 22 % · 16 %) |    7 % |                               3.0 · 36 % · 36 % · 1.2 |      31 · 23 % | parking 59 %, none 24 %, demand 17 % |        0 |
| 4 lanes, staff only                |       40.8 |       192 |     $2.49M |       $0 |              41.8 (27.7 · 0.9 · 10.7 · 1.2 · 1.2) |                     92 % (13 % · 43 % · 20 % · 16 %) |    2 % |                               4.0 · 27 % · 36 % · 0.8 |      31 · 24 % | none 45 %, demand 40 %, parking 15 % |        0 |
| 2 lanes, slow scanning, staff only |       27.8 |       123 |     $1.60M |       $0 |              65.3 (23.3 · 0.1 · 8.5 · 28.8 · 4.6) |                      99 % (8 % · 26 % · 55 % · 10 %) |   37 % |                              2.0 · 100 % · 0 % · 12.8 |      31 · 15 % |                       checkout 100 % |        0 |
| 3 lanes, slow scanning, staff only |       33.8 |       159 |     $2.07M |       $0 |              53.2 (27.3 · 0.5 · 9.9 · 10.8 · 4.7) |                     98 % (11 % · 34 % · 40 % · 13 %) |   22 % |                               3.0 · 87 % · 13 % · 5.9 |      31 · 20 % |                       checkout 100 % |        0 |
| 4 lanes, slow scanning, staff only |       37.8 |       176 |     $2.30M |       $0 |              48.1 (27.9 · 0.7 · 10.6 · 4.3 · 4.7) |                     96 % (12 % · 38 % · 31 % · 14 %) |   10 % |                               4.0 · 74 % · 22 % · 2.5 |      31 · 22 % |          parking 89 %, checkout 11 % |        0 |
| 1 sellers per stand                |       39.0 |       182 |     $2.35M |       $0 |              46.0 (27.8 · 2.9 · 10.6 · 3.3 · 1.3) |                     95 % (12 % · 44 % · 24 % · 15 %) |    8 % |                               2.0 · 52 % · 43 % · 1.9 |      15 · 46 % |              parking 83 %, none 17 % |        0 |
| 2 sellers per stand                |       41.0 |       195 |     $2.54M |       $0 |              43.1 (27.7 · 0.2 · 10.7 · 3.2 · 1.3) |                     93 % (13 % · 40 % · 25 % · 15 %) |    3 % |                               2.0 · 55 % · 38 % · 2.0 |      30 · 25 % |              none 64 %, parking 36 % |        0 |
| 3 sellers per stand                |       40.5 |       193 |     $2.50M |       $0 |              43.0 (27.9 · 0.1 · 10.6 · 3.2 · 1.3) |                     93 % (13 % · 40 % · 25 % · 15 %) |    3 % |                               2.0 · 54 % · 38 % · 1.9 |      45 · 17 % |              none 52 %, parking 48 % |        0 |
| 4 sellers per stand                |       40.5 |       193 |     $2.50M |       $0 |              43.0 (27.9 · 0.1 · 10.6 · 3.2 · 1.3) |                     93 % (13 % · 40 % · 25 % · 15 %) |    3 % |                               2.0 · 54 % · 38 % · 1.9 |      60 · 12 % |              none 52 %, parking 48 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |    Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | ---------: | -----------------: |
| 3 lanes, staff only |         +0.3 |       −$8.7K | $16.97M |          – |           7.02 min |
| 4 lanes, staff only |         +1.3 |      +$71.0K | $94.39M | 1329.5 min |          39.04 min |
| 1 sellers per stand |         -0.5 |      −$69.0K |       – |          – |                  – |
| 2 sellers per stand |         +1.5 |     +$117.6K |   $1.7K |    0.0 min |           0.00 min |
| 3 sellers per stand |         +1.0 |      +$83.6K |  $85.2K |    1.0 min |           0.04 min |
| 4 sellers per stand |         +1.0 |      +$83.6K |  $2.33M |   27.9 min |           0.96 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 22 % |     0.0 |      31.0 |     $210.1K |                 $52.5K |
| egg        |     1.0 | 50 % |     0.1 |      11.0 |       $9.2K |                  $9.2K |
| corn       |     2.0 | 41 % |     0.1 |      21.5 |     $228.7K |                $114.3K |
| coffee     |     4.0 | 43 % |     0.0 |      41.3 |     $625.2K |                $156.3K |
| berry      |     2.0 | 72 % |     0.5 |      21.0 |     $303.4K |                $151.7K |
| garden     |     8.0 |  7 % |     0.0 |      26.0 |     $408.4K |                 $51.1K |
| bakery     |     4.0 | 25 % |     0.0 |      21.3 |     $431.4K |                $107.9K |
| dairy      |     6.0 |  7 % |     0.0 |      14.0 |     $201.3K |                 $33.6K |

## Frozen market at minute 240

Store: checkout 10 + 2nd, extra lanes 1, carts 30 (bays 50), marketing 22, expansion 4.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |        314 (10) |   2 / 4 |    40 |       $162.8K |       0.47 |                128.5 |                $20.92M |
| egg        |         248 (8) |   4 / 4 |    36 |        $45.2K |       0.69 |                 87.5 |                 $3.95M |
| corn       |         264 (9) |   4 / 4 |    36 |       $137.2K |       0.75 |                 80.0 |                $10.98M |
| coffee     |        300 (10) |   2 / 4 |    44 |       $373.6K |       0.60 |                 99.5 |                $37.17M |
| berry      |         272 (9) |   4 / 4 |    36 |       $155.4K |       0.86 |                 70.0 |                $10.88M |
| garden     |        307 (10) |   4 / 4 |    44 |       $254.8K |       0.66 |                 90.5 |                $23.06M |
| bakery     |         289 (9) |   2 / 4 |    40 |       $195.0K |       0.86 |                 69.6 |                $13.57M |
| dairy      |         265 (9) |   3 / 4 |    40 |       $192.8K |       0.93 |                 64.2 |                $12.39M |

| Variant                            | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |                                  Limit | Walkouts |
| ---------------------------------- | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | -------------------------------------: | -------: |
| as frozen, staff only              |       76.3 |       445 |   $155.54M |       $0 |               37.5 (30.1 · 0.1 · 3.8 · 2.8 · 0.8) |                     94 % (15 % · 31 % · 29 % · 19 %) |    3 % |                               3.0 · 46 % · 51 % · 3.2 |      46 · 10 % |                none 76 %, parking 22 % |        0 |
| as frozen, player helps            |       74.5 |       433 |   $151.65M |   $1.18M |               38.0 (30.3 · 0.1 · 3.7 · 3.1 · 0.8) |                     94 % (15 % · 31 % · 30 % · 19 %) |    3 % |                               3.0 · 44 % · 54 % · 3.7 |      46 · 10 % |                none 70 %, parking 30 % |        0 |
| as frozen, active player           |       76.5 |       444 |   $156.06M |  $963.6K |               37.5 (30.2 · 0.1 · 3.8 · 2.7 · 0.8) |                     95 % (16 % · 31 % · 29 % · 19 %) |    2 % |                               3.0 · 45 % · 52 % · 3.2 |      46 · 10 % |                             none 100 % |        0 |
| 2 lanes, staff only                |       73.5 |       427 |   $149.78M |       $0 |               40.2 (32.4 · 0.1 · 3.8 · 3.2 · 0.8) |                     97 % (15 % · 30 % · 35 % · 18 %) |    6 % |                               2.0 · 64 % · 35 % · 3.6 |      46 · 10 % |                parking 77 %, none 23 % |        0 |
| 4 lanes, staff only                |       76.5 |       445 |   $156.42M |       $0 |               36.6 (29.4 · 0.1 · 3.9 · 2.4 · 0.8) |                     92 % (16 % · 31 % · 26 % · 19 %) |    2 % |                               4.0 · 36 % · 58 % · 2.8 |      46 · 11 % |                             none 100 % |        0 |
| 2 lanes, slow scanning, staff only |       24.3 |       139 |    $48.07M |       $0 |             109.6 (16.8 · 0.0 · 1.8 · 85.2 · 5.8) |                       100 % (4 % · 8 % · 82 % · 5 %) |   74 % |                              2.0 · 100 % · 0 % · 37.3 |       46 · 3 % |                         checkout 100 % |        0 |
| 3 lanes, slow scanning, staff only |       34.8 |       194 |    $67.29M |       $0 |              82.7 (23.8 · 0.1 · 2.6 · 50.6 · 5.6) |                       99 % (6 % · 13 % · 72 % · 8 %) |   59 % |                              3.0 · 100 % · 0 % · 29.3 |       46 · 4 % |                         checkout 100 % |        0 |
| 4 lanes, slow scanning, staff only |       45.0 |       253 |    $87.78M |       $0 |              64.6 (24.9 · 0.1 · 3.1 · 31.0 · 5.6) |                      99 % (9 % · 17 % · 63 % · 10 %) |   47 % |                              4.0 · 100 % · 0 % · 23.0 |       46 · 6 % |                         checkout 100 % |        0 |
| 1 sellers per stand                |       74.8 |       437 |   $153.82M |       $0 |               38.3 (30.1 · 0.6 · 3.8 · 3.1 · 0.8) |                     95 % (15 % · 32 % · 29 % · 19 %) |    5 % |                               3.0 · 45 % · 52 % · 3.6 |      15 · 31 % |                parking 52 %, none 48 % |        0 |
| 2 sellers per stand                |       76.3 |       445 |   $155.54M |       $0 |               37.5 (30.1 · 0.1 · 3.8 · 2.8 · 0.8) |                     94 % (15 % · 31 % · 29 % · 19 %) |    3 % |                               3.0 · 46 % · 51 % · 3.2 |      30 · 16 % |                none 76 %, parking 22 % |        0 |
| 3 sellers per stand                |       75.0 |       435 |   $152.05M |       $0 |               37.7 (29.8 · 0.1 · 3.8 · 3.3 · 0.8) |                     94 % (15 % · 31 % · 30 % · 19 %) |    5 % |                               3.0 · 44 % · 53 % · 3.9 |      45 · 10 % | none 62 %, parking 27 %, checkout 10 % |        0 |
| 4 sellers per stand                |       75.0 |       435 |   $152.05M |       $0 |               37.7 (29.8 · 0.1 · 3.8 · 3.3 · 0.8) |                     94 % (15 % · 31 % · 30 % · 19 %) |    5 % |                               3.0 · 44 % · 53 % · 3.9 |       60 · 8 % | none 62 %, parking 27 %, checkout 10 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |  Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | -------: | -----------------: |
| 2 lanes, staff only |         -2.8 |      −$5.77M |       – |        – |                  – |
| 4 lanes, staff only |         +0.3 |     +$874.2K | $77.42M | 88.6 min |           0.50 min |
| 1 sellers per stand |         -1.5 |      −$1.73M |       – |        – |                  – |
| 2 sellers per stand |         +0.0 |          +$0 |       – |        – |                  – |
| 3 sellers per stand |         -1.3 |      −$3.50M |  $43.2K |        – |           0.00 min |
| 4 sellers per stand |         -1.3 |      −$3.50M |  $1.42M |        – |           0.01 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 17 % |     0.0 |      91.0 |     $26.86M |                 $6.72M |
| egg        |     4.0 | 11 % |     0.0 |      39.5 |      $1.78M |                $445.9K |
| corn       |     8.0 |  5 % |     0.0 |      35.8 |      $7.63M |                $953.2K |
| coffee     |     4.0 | 21 % |     0.0 |      88.0 |     $45.48M |                $11.37M |
| berry      |     8.0 |  6 % |     0.0 |      33.0 |      $9.33M |                 $1.17M |
| garden     |     8.0 |  9 % |     0.0 |      68.3 |     $33.27M |                 $4.16M |
| bakery     |     4.0 | 17 % |     0.0 |      49.0 |     $20.17M |                 $5.04M |
| dairy      |     6.0 | 10 % |     0.0 |      40.0 |     $11.02M |                 $1.84M |

## Early automation, side by side (final curves)

| Minute | Sales active | Sales automation | Ratio | Orders/min active · automation | Stands limit active · automation | Automation behind by |
| ------ | -----------: | ---------------: | ----: | -----------------------------: | -------------------------------: | -------------------: |
| 5      |         $877 |             $881 | 100 % |                    14.0 · 14.0 |                      34 % · 19 % |             -0.1 min |
| 10     |        $3.2K |            $2.6K |  82 % |                    17.8 · 17.2 |                      15 % · 40 % |              0.9 min |
| 15     |       $11.1K |            $6.9K |  62 % |                    22.0 · 20.2 |                      45 % · 50 % |              2.1 min |
| 20     |       $29.2K |           $19.4K |  66 % |                    30.0 · 27.8 |                      18 % · 20 % |              1.8 min |
| 30     |      $393.9K |          $298.0K |  76 % |                    33.2 · 32.6 |                      10 % · 10 % |              1.1 min |
| 45     |       $6.22M |           $4.56M |  73 % |                    34.3 · 33.9 |                        0 % · 0 % |              1.3 min |
| 60     |      $34.05M |          $31.66M |  93 % |                    40.4 · 39.5 |                        0 % · 0 % |              0.8 min |

- 5 min, quality/sellers/speed: active tomato 3/1/1, egg 1/1/1, corn 1/1/1; automation tomato 3/1/1, egg 1/1/1, corn 1/1/1
- 10 min, quality/sellers/speed: active tomato 8/1/4, egg 4/1/2, corn 2/1/1; automation tomato 5/1/5, egg 4/1/4, corn 2/1/1
- 15 min, quality/sellers/speed: active tomato 10/2/10, egg 4/1/6, corn 2/1/6, coffee 1/1/1, berry 1/1/1; automation tomato 10/1/6, egg 5/1/8, corn 3/1/1
- 20 min, quality/sellers/speed: active tomato 16/2/10, egg 6/1/8, corn 7/1/6, coffee 10/1/7, berry 10/1/1, garden 1/1/1, bakery 1/1/1; automation tomato 11/1/6, egg 5/2/8, corn 4/1/5, coffee 8/1/1, berry 10/1/1
- 30 min, quality/sellers/speed: active tomato 59/2/10, egg 13/2/8, corn 41/1/6, coffee 40/2/11, berry 36/1/6, garden 29/1/1, bakery 48/2/12, dairy 37/1/1; automation tomato 62/1/6, egg 13/2/8, corn 45/1/5, coffee 43/2/10, berry 33/1/1, garden 8/1/1, bakery 33/1/1, dairy 27/1/1
- 45 min, quality/sellers/speed: active tomato 102/2/10, egg 42/2/8, corn 68/1/6, coffee 79/2/11, berry 75/1/6, garden 108/2/23, bakery 90/2/12, dairy 58/1/1; automation tomato 101/1/6, egg 37/2/8, corn 72/1/5, coffee 77/2/10, berry 75/1/1, garden 100/3/24, bakery 84/2/11, dairy 57/1/1
- 60 min, quality/sellers/speed: active tomato 126/2/10, egg 65/2/8, corn 100/1/6, coffee 125/2/11, berry 113/1/6, garden 136/2/23, bakery 119/2/12, dairy 105/1/1; automation tomato 127/1/6, egg 65/2/8, corn 102/1/5, coffee 119/2/22, berry 114/2/12, garden 122/3/24, bakery 118/2/11, dairy 106/3/24
