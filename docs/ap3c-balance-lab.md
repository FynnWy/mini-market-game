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

Store: checkout 5, extra lanes 0, carts 6 (bays 23), marketing 4, expansion 3.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |          14 (2) |   2 / 2 |    10 |           $36 |       1.75 |                 34.3 |                  $1.2K |
| egg        |           5 (1) |   2 / 2 |     8 |           $13 |       2.35 |                 25.5 |                   $332 |
| corn       |           4 (1) |   1 / 2 |     7 |           $16 |       2.69 |                 22.3 |                   $357 |
| coffee     |           8 (1) |   1 / 2 |     6 |           $29 |       3.21 |                 18.7 |                   $542 |
| berry      |          10 (2) |   1 / 2 |     1 |           $62 |       4.00 |                 15.0 |                   $930 |
| garden     |           1 (1) |   1 / 2 |     1 |            $8 |       4.40 |                 13.6 |                   $109 |

| Variant                  | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |                                              Limit | Walkouts |
| ------------------------ | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | -------------------------------------------------: | -------: |
| as frozen, staff only    |       33.3 |       109 |      $5.2K |       $0 |               40.6 (24.9 · 2.3 · 8.6 · 3.7 · 1.2) |                     94 % (14 % · 40 % · 24 % · 16 %) |    4 % |                               1.0 · 81 % · 15 % · 1.8 |      13 · 36 % | none 48 %, parking 28 %, demand 15 %, checkout 8 % |        0 |
| as frozen, player helps  |       34.5 |       115 |      $5.6K |     $808 |               37.5 (25.0 · 1.2 · 6.8 · 3.4 · 1.0) |                     89 % (14 % · 35 % · 24 % · 16 %) |    1 % |                               1.0 · 74 % · 21 % · 1.8 |      13 · 29 % |               demand 68 %, checkout 22 %, none 9 % |        0 |
| as frozen, active player |       33.8 |       112 |      $5.4K |      $87 |               40.3 (24.5 · 1.8 · 8.1 · 4.7 · 1.2) |                     94 % (14 % · 38 % · 26 % · 16 %) |    2 % |                               1.0 · 82 % · 15 % · 2.4 |      13 · 34 % |               checkout 62 %, none 30 %, demand 8 % |        0 |
| 2 lanes, staff only      |       32.8 |       107 |      $5.0K |       $0 |               39.4 (25.6 · 2.4 · 8.4 · 1.9 · 1.2) |                     91 % (14 % · 40 % · 20 % · 17 %) |    5 % |                               2.0 · 43 % · 34 % · 0.9 |      13 · 36 % |               parking 53 %, demand 30 %, none 17 % |        0 |
| 1 sellers per stand      |       33.0 |       107 |      $5.1K |       $0 |               41.5 (24.5 · 3.4 · 8.5 · 4.0 · 1.2) |                     95 % (14 % · 42 % · 24 % · 15 %) |    6 % |                               1.0 · 78 % · 16 % · 1.9 |      10 · 45 % | parking 39 %, checkout 26 %, none 26 %, stands 5 % |        0 |
| 2 sellers per stand      |       34.0 |       113 |      $5.7K |       $0 |               39.7 (25.2 · 0.9 · 8.6 · 3.9 · 1.2) |                     93 % (14 % · 37 % · 26 % · 16 %) |    2 % |                               1.0 · 82 % · 14 % · 2.0 |      20 · 24 % |              none 78 %, checkout 12 %, demand 10 % |        0 |
| 3 sellers per stand      |       34.0 |       112 |      $5.2K |       $0 |               39.3 (24.5 · 0.7 · 8.9 · 3.9 · 1.2) |                     93 % (14 % · 37 % · 25 % · 16 %) |    2 % |                               1.0 · 82 % · 15 % · 2.1 |      24 · 20 % |              none 50 %, checkout 31 %, demand 19 % |        0 |
| 4 sellers per stand      |       34.0 |       112 |      $5.2K |       $0 |               39.3 (24.5 · 0.7 · 8.9 · 3.9 · 1.2) |                     93 % (14 % · 37 % · 25 % · 16 %) |    2 % |                               1.0 · 82 % · 15 % · 2.1 |      24 · 20 % |              none 50 %, checkout 31 %, demand 19 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price | Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | ------: | -----------------: |
| 2 lanes, staff only |         -0.5 |        −$219 | $384.3K |       – |          73.75 min |
| 1 sellers per stand |         -0.3 |        −$116 |       – |       – |                  – |
| 2 sellers per stand |         +0.8 |        +$510 |   $2.5K | 4.8 min |           0.47 min |
| 3 sellers per stand |         +0.8 |          −$1 |  $78.8K |       – |          15.12 min |
| 4 sellers per stand |         +0.8 |          −$1 |  $1.73M |       – |         332.46 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 20 % |     0.2 |      30.3 |       $1.8K |                   $461 |
| egg        |     2.0 | 27 % |     0.0 |      14.8 |        $192 |                    $96 |
| corn       |     2.0 | 36 % |     0.1 |      18.8 |        $447 |                   $224 |
| coffee     |     2.0 | 51 % |     0.2 |      22.5 |        $979 |                   $489 |
| berry      |     2.0 | 51 % |     0.7 |      16.3 |       $1.7K |                   $848 |
| garden     |     1.0 | 53 % |     0.1 |       6.5 |         $52 |                    $52 |

## Frozen market at minute 60

Store: checkout 6 + 2nd, extra lanes 0, carts 11 (bays 31), marketing 8, expansion 4.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |         128 (6) |   2 / 4 |    10 |         $4.2K |       1.75 |                 34.3 |                $144.8K |
| egg        |          70 (4) |   2 / 3 |     8 |          $829 |       2.35 |                 25.5 |                 $21.2K |
| corn       |         102 (6) |   1 / 4 |     7 |         $6.8K |       2.69 |                 22.3 |                $151.4K |
| coffee     |         123 (6) |   2 / 4 |    19 |         $9.8K |       1.81 |                 33.1 |                $323.2K |
| berry      |         117 (6) |   1 / 4 |     8 |         $8.5K |       2.94 |                 20.4 |                $173.9K |
| garden     |         125 (6) |   2 / 4 |     8 |         $6.6K |       3.23 |                 18.6 |                $122.6K |
| bakery     |         123 (6) |   2 / 4 |    10 |        $10.6K |       3.23 |                 18.6 |                $196.3K |
| dairy      |         106 (6) |   3 / 4 |    24 |         $9.9K |       1.89 |                 31.8 |                $313.1K |

| Variant                            | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |          Limit | Walkouts |
| ---------------------------------- | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | -------------: | -------: |
| as frozen, staff only              |       41.5 |       195 |     $2.49M |       $0 |              43.5 (28.3 · 0.3 · 10.4 · 3.2 · 1.3) |                     96 % (13 % · 41 % · 26 % · 16 %) |   13 % |                               2.0 · 56 % · 37 % · 2.1 |      28 · 26 % |   parking 99 % |        0 |
| as frozen, player helps            |       42.0 |       199 |     $2.51M |  $145.2K |               42.9 (28.4 · 0.3 · 9.7 · 3.4 · 1.2) |                     95 % (14 % · 39 % · 26 % · 16 %) |   10 % |                               2.0 · 54 % · 39 % · 2.2 |      28 · 24 % |   parking 99 % |        0 |
| as frozen, active player           |       42.5 |       201 |     $2.55M |  $132.6K |               43.1 (28.6 · 0.3 · 9.7 · 3.3 · 1.2) |                     95 % (14 % · 39 % · 26 % · 16 %) |   11 % |                               2.0 · 55 % · 39 % · 2.2 |      28 · 24 % |   parking 99 % |        0 |
| 3 lanes, staff only                |       41.0 |       192 |     $2.45M |       $0 |              43.6 (29.1 · 0.3 · 10.7 · 2.2 · 1.3) |                     94 % (13 % · 41 % · 24 % · 16 %) |   14 % |                               3.0 · 37 % · 42 % · 1.4 |      28 · 26 % |  parking 100 % |        0 |
| 4 lanes, staff only                |       42.0 |       198 |     $2.51M |       $0 |              41.9 (28.1 · 0.4 · 10.7 · 1.4 · 1.2) |                     93 % (13 % · 42 % · 21 % · 16 %) |   11 % |                               4.0 · 28 % · 41 % · 0.9 |      28 · 27 % |  parking 100 % |        0 |
| 2 lanes, slow scanning, staff only |       27.3 |       125 |     $1.62M |       $0 |              67.6 (22.9 · 0.1 · 8.6 · 31.3 · 4.7) |                      99 % (8 % · 24 % · 57 % · 10 %) |   47 % |                               2.0 · 95 % · 5 % · 13.4 |      28 · 16 % | checkout 100 % |        0 |
| 3 lanes, slow scanning, staff only |       34.0 |       157 |     $2.01M |       $0 |              53.6 (27.1 · 0.2 · 9.5 · 12.2 · 4.6) |                     98 % (11 % · 32 % · 42 % · 13 %) |   30 % |                               3.0 · 86 % · 14 % · 6.5 |      28 · 21 % | checkout 100 % |        0 |
| 4 lanes, slow scanning, staff only |       39.5 |       183 |     $2.34M |       $0 |              46.1 (27.5 · 0.2 · 10.1 · 3.7 · 4.6) |                     97 % (12 % · 38 % · 31 % · 15 %) |   19 % |                               4.0 · 76 % · 22 % · 2.3 |      28 · 25 % |  parking 100 % |        0 |
| 1 sellers per stand                |       40.5 |       189 |     $2.43M |       $0 |              44.9 (27.8 · 2.1 · 10.4 · 3.3 · 1.3) |                     97 % (13 % · 44 % · 25 % · 15 %) |   16 % |                               2.0 · 54 % · 40 % · 2.0 |      15 · 48 % |  parking 100 % |        0 |
| 2 sellers per stand                |       42.3 |       198 |     $2.54M |       $0 |              43.2 (28.2 · 0.2 · 10.5 · 3.1 · 1.3) |                     96 % (13 % · 41 % · 26 % · 16 %) |   12 % |                               2.0 · 57 % · 38 % · 2.0 |      30 · 25 % |  parking 100 % |        0 |
| 3 sellers per stand                |       42.3 |       198 |     $2.54M |       $0 |              43.4 (28.2 · 0.1 · 10.6 · 3.2 · 1.3) |                     96 % (13 % · 41 % · 26 % · 16 %) |   12 % |                               2.0 · 57 % · 38 % · 2.1 |      45 · 17 % |  parking 100 % |        0 |
| 4 sellers per stand                |       42.3 |       198 |     $2.54M |       $0 |              43.4 (28.2 · 0.1 · 10.6 · 3.2 · 1.3) |                     96 % (13 % · 41 % · 26 % · 16 %) |   12 % |                               2.0 · 57 % · 38 % · 2.1 |      60 · 12 % |  parking 100 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |    Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | ---------: | -----------------: |
| 3 lanes, staff only |         -0.5 |      −$40.3K | $16.97M |          – |           6.82 min |
| 4 lanes, staff only |         +0.5 |      +$21.3K | $94.39M | 4436.9 min |          37.94 min |
| 1 sellers per stand |         -1.0 |      −$57.3K |       – |          – |                  – |
| 2 sellers per stand |         +0.8 |      +$55.3K |   $1.3K |    0.0 min |           0.00 min |
| 3 sellers per stand |         +0.8 |      +$55.3K |  $96.3K |    1.7 min |           0.04 min |
| 4 sellers per stand |         +0.8 |      +$55.3K |  $2.59M |   46.9 min |           1.04 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 23 % |     0.0 |      31.8 |     $224.9K |                 $56.2K |
| egg        |     2.0 | 21 % |     0.0 |      11.3 |       $9.3K |                  $4.7K |
| corn       |     2.0 | 42 % |     0.1 |      19.5 |     $185.2K |                 $92.6K |
| coffee     |     4.0 | 30 % |     0.0 |      37.3 |     $529.1K |                $132.3K |
| berry      |     2.0 | 53 % |     0.0 |      22.5 |     $336.5K |                $168.2K |
| garden     |     4.0 | 33 % |     0.0 |      26.5 |     $375.0K |                 $93.8K |
| bakery     |     4.0 | 30 % |     0.0 |      27.0 |     $561.0K |                $140.3K |
| dairy      |     6.0 |  8 % |     0.0 |      18.8 |     $266.6K |                 $44.4K |

## Frozen market at minute 240

Store: checkout 19 + 2nd, extra lanes 1, carts 30 (bays 50), marketing 24, expansion 4.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |        310 (10) |   2 / 4 |    40 |       $160.8K |       0.47 |                128.5 |                $20.66M |
| egg        |         245 (8) |   2 / 4 |    36 |        $44.6K |       0.69 |                 87.5 |                 $3.90M |
| corn       |         263 (9) |   3 / 4 |    36 |       $136.7K |       0.75 |                 80.0 |                $10.94M |
| coffee     |         298 (9) |   2 / 4 |    40 |       $185.5K |       0.72 |                 83.4 |                $15.48M |
| berry      |         271 (9) |   2 / 4 |    36 |       $154.9K |       0.86 |                 70.0 |                $10.84M |
| garden     |        302 (10) |   2 / 4 |    44 |       $250.7K |       0.66 |                 90.5 |                $22.69M |
| bakery     |         287 (9) |   2 / 4 |    40 |       $193.7K |       0.86 |                 69.6 |                $13.48M |
| dairy      |         258 (9) |   3 / 4 |    40 |       $187.8K |       0.93 |                 64.2 |                $12.06M |

| Variant                            | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |                   Limit | Walkouts |
| ---------------------------------- | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | ----------------------: | -------: |
| as frozen, staff only              |       77.8 |       451 |   $135.55M |       $0 |               38.1 (30.9 · 0.1 · 4.3 · 2.5 · 0.4) |                     95 % (16 % · 32 % · 27 % · 20 %) |    6 % |                               3.0 · 31 % · 66 % · 2.9 |      34 · 15 % | parking 90 %, none 10 % |        0 |
| as frozen, player helps            |       77.0 |       446 |   $134.04M |       $0 |               37.7 (30.7 · 0.1 · 4.1 · 2.4 · 0.4) |                     94 % (16 % · 32 % · 27 % · 20 %) |    5 % |                               3.0 · 31 % · 67 % · 2.9 |      34 · 14 % | parking 70 %, none 30 % |        0 |
| as frozen, active player           |       77.5 |       448 |   $134.90M |  $755.0K |               37.5 (30.8 · 0.1 · 4.1 · 2.2 · 0.4) |                     94 % (16 % · 32 % · 27 % · 20 %) |    6 % |                               3.0 · 30 % · 64 % · 2.9 |      34 · 14 % | parking 75 %, none 25 % |        0 |
| 2 lanes, staff only                |       78.8 |       456 |   $137.32M |       $0 |               38.1 (30.9 · 0.1 · 4.2 · 2.6 · 0.4) |                     96 % (16 % · 32 % · 30 % · 19 %) |    6 % |                               2.0 · 45 % · 52 % · 3.2 |      34 · 15 % | parking 65 %, none 35 % |        0 |
| 4 lanes, staff only                |       78.3 |       455 |   $136.47M |       $0 |               36.8 (30.1 · 0.1 · 4.3 · 2.0 · 0.4) |                     93 % (16 % · 33 % · 25 % · 20 %) |    4 % |                               4.0 · 25 % · 68 % · 2.3 |      34 · 15 % | none 58 %, parking 42 % |        0 |
| 2 lanes, slow scanning, staff only |       24.8 |       137 |    $42.04M |       $0 |             106.8 (17.5 · 0.0 · 2.0 · 81.6 · 5.6) |                       100 % (4 % · 9 % · 82 % · 5 %) |   75 % |                               2.0 · 98 % · 2 % · 37.0 |       34 · 4 % |          checkout 100 % |        0 |
| 3 lanes, slow scanning, staff only |       34.5 |       192 |    $57.99M |       $0 |              81.7 (23.7 · 0.1 · 2.8 · 49.5 · 5.7) |                      100 % (6 % · 13 % · 72 % · 8 %) |   61 % |                               3.0 · 97 % · 3 % · 29.2 |       34 · 6 % |          checkout 100 % |        0 |
| 4 lanes, slow scanning, staff only |       45.3 |       256 |    $77.86M |       $0 |              64.6 (25.4 · 0.1 · 3.2 · 30.4 · 5.5) |                      99 % (9 % · 17 % · 63 % · 10 %) |   49 % |                               4.0 · 99 % · 1 % · 22.8 |       34 · 8 % |          checkout 100 % |        0 |
| 1 sellers per stand                |       77.0 |       445 |   $133.55M |       $0 |               38.6 (31.0 · 0.8 · 4.3 · 2.2 · 0.4) |                     94 % (16 % · 33 % · 27 % · 19 %) |    7 % |                               3.0 · 31 % · 62 % · 2.6 |      15 · 33 % | parking 82 %, none 18 % |        0 |
| 2 sellers per stand                |       77.8 |       451 |   $135.55M |       $0 |               38.1 (30.9 · 0.1 · 4.3 · 2.5 · 0.4) |                     95 % (16 % · 32 % · 27 % · 20 %) |    6 % |                               3.0 · 31 % · 66 % · 2.9 |      30 · 17 % | parking 90 %, none 10 % |        0 |
| 3 sellers per stand                |       77.5 |       449 |   $135.20M |       $0 |               38.2 (31.1 · 0.1 · 4.2 · 2.4 · 0.4) |                     95 % (16 % · 32 % · 28 % · 19 %) |    7 % |                               3.0 · 31 % · 64 % · 3.2 |      45 · 11 % | parking 84 %, none 16 % |        0 |
| 4 sellers per stand                |       77.5 |       449 |   $135.20M |       $0 |               38.2 (31.1 · 0.1 · 4.2 · 2.4 · 0.4) |                     95 % (16 % · 32 % · 28 % · 19 %) |    7 % |                               3.0 · 31 % · 64 % · 3.2 |       60 · 8 % | parking 84 %, none 16 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |  Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | -------: | -----------------: |
| 2 lanes, staff only |         +1.0 |      +$1.76M |       – |        – |                  – |
| 4 lanes, staff only |         +0.5 |     +$915.8K | $77.42M | 84.5 min |           0.57 min |
| 1 sellers per stand |         -0.8 |      −$2.00M |       – |        – |                  – |
| 2 sellers per stand |         +0.0 |          +$0 |       – |        – |                  – |
| 3 sellers per stand |         -0.3 |     −$356.4K |  $80.6K |        – |           0.00 min |
| 4 sellers per stand |         -0.3 |     −$356.4K |  $2.58M |        – |           0.02 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 18 % |     0.0 |      93.5 |     $27.33M |                 $6.83M |
| egg        |     2.0 | 21 % |     0.0 |      39.3 |      $1.75M |                $875.7K |
| corn       |     6.0 |  7 % |     0.0 |      33.3 |      $7.17M |                 $1.19M |
| coffee     |     4.0 | 25 % |     0.0 |      83.8 |     $21.20M |                 $5.30M |
| berry      |     4.0 | 11 % |     0.0 |      35.5 |      $9.75M |                 $2.44M |
| garden     |     4.0 | 19 % |     0.0 |      71.5 |     $36.23M |                 $9.06M |
| bakery     |     4.0 | 16 % |     0.0 |      49.3 |     $19.31M |                 $4.83M |
| dairy      |     6.0 | 11 % |     0.0 |      45.3 |     $12.82M |                 $2.14M |

## Early automation, side by side (final curves)

| Minute | Sales active | Sales automation | Ratio | Orders/min active · automation | Stands limit active · automation | Automation behind by |
| ------ | -----------: | ---------------: | ----: | -----------------------------: | -------------------------------: | -------------------: |
| 5      |         $877 |             $881 | 100 % |                    14.0 · 14.0 |                      34 % · 19 % |             -0.1 min |
| 10     |        $3.2K |            $2.6K |  82 % |                    17.8 · 17.2 |                      15 % · 40 % |              0.9 min |
| 15     |       $11.1K |            $6.9K |  62 % |                    22.0 · 20.2 |                      45 % · 50 % |              2.1 min |
| 20     |       $29.2K |           $19.4K |  66 % |                    30.0 · 27.8 |                      18 % · 20 % |              1.8 min |
| 30     |      $393.9K |          $298.0K |  76 % |                    33.2 · 32.6 |                      10 % · 10 % |              1.1 min |
| 45     |       $6.22M |           $4.56M |  73 % |                    34.3 · 33.9 |                        0 % · 0 % |              1.3 min |
| 60     |      $33.39M |          $31.64M |  95 % |                    40.2 · 39.5 |                        0 % · 0 % |              0.7 min |

- 5 min, quality/sellers/speed: active tomato 3/1/1, egg 1/1/1, corn 1/1/1; automation tomato 3/1/1, egg 1/1/1, corn 1/1/1
- 10 min, quality/sellers/speed: active tomato 8/1/4, egg 4/1/2, corn 2/1/1; automation tomato 5/1/5, egg 4/1/4, corn 2/1/1
- 15 min, quality/sellers/speed: active tomato 10/2/10, egg 4/1/6, corn 2/1/6, coffee 1/1/1, berry 1/1/1; automation tomato 10/1/6, egg 5/1/8, corn 3/1/1
- 20 min, quality/sellers/speed: active tomato 16/2/10, egg 6/1/8, corn 7/1/6, coffee 10/1/7, berry 10/1/1, garden 1/1/1, bakery 1/1/1; automation tomato 11/1/6, egg 5/2/8, corn 4/1/5, coffee 8/1/1, berry 10/1/1
- 30 min, quality/sellers/speed: active tomato 59/2/10, egg 13/2/8, corn 41/1/6, coffee 40/2/11, berry 36/1/6, garden 29/1/1, bakery 48/2/12, dairy 37/1/1; automation tomato 62/1/6, egg 13/2/8, corn 45/1/5, coffee 43/2/10, berry 33/1/1, garden 8/1/1, bakery 33/1/1, dairy 27/1/1
- 45 min, quality/sellers/speed: active tomato 102/2/10, egg 42/2/8, corn 68/1/6, coffee 79/2/11, berry 75/1/6, garden 108/2/23, bakery 90/2/12, dairy 58/1/1; automation tomato 101/1/6, egg 37/2/8, corn 72/1/5, coffee 77/2/10, berry 75/1/1, garden 100/3/24, bakery 84/2/11, dairy 57/1/1
- 60 min, quality/sellers/speed: active tomato 128/2/10, egg 64/2/8, corn 102/1/6, coffee 125/2/11, berry 113/1/6, garden 132/2/23, bakery 122/2/12, dairy 101/1/1; automation tomato 124/1/6, egg 66/2/8, corn 101/1/5, coffee 119/2/22, berry 113/2/12, garden 121/3/24, bakery 119/2/11, dairy 108/3/24
