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
| tomato     |          19 (2) |   2 / 2 |    10 |           $46 |       1.75 |                 34.3 |                  $1.6K |
| egg        |           5 (1) |   1 / 2 |     5 |           $13 |       2.68 |                 22.4 |                   $291 |
| corn       |           4 (1) |   1 / 2 |     6 |           $16 |       2.81 |                 21.4 |                   $342 |
| coffee     |           8 (1) |   1 / 2 |     1 |           $29 |       4.00 |                 15.0 |                   $435 |
| berry      |          10 (2) |   1 / 2 |     6 |           $62 |       3.21 |                 18.7 |                  $1.2K |
| garden     |           2 (1) |   1 / 2 |     1 |           $10 |       4.40 |                 13.6 |                   $136 |
| bakery     |           1 (1) |   1 / 2 |     1 |           $13 |       4.80 |                 12.5 |                   $163 |

| Variant                  | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |                                               Limit | Walkouts |
| ------------------------ | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | --------------------------------------------------: | -------: |
| as frozen, staff only    |       33.5 |       111 |      $5.6K |       $0 |               42.9 (25.5 · 1.8 · 9.2 · 5.1 · 1.2) |                     96 % (14 % · 40 % · 27 % · 15 %) |    8 % |                               1.0 · 80 % · 16 % · 2.5 |      13 · 40 % |              checkout 59 %, parking 27 %, none 14 % |        0 |
| as frozen, player helps  |       35.0 |       117 |      $5.4K |     $797 |               39.1 (25.3 · 1.2 · 8.3 · 3.3 · 1.0) |                     92 % (14 % · 39 % · 24 % · 15 %) |    5 % |                               1.0 · 71 % · 21 % · 1.8 |      13 · 36 % | checkout 26 %, none 26 %, demand 25 %, parking 23 % |        0 |
| as frozen, active player |       33.8 |       112 |      $5.6K |     $250 |               41.3 (25.4 · 1.4 · 8.8 · 4.7 · 1.1) |                     95 % (14 % · 39 % · 27 % · 15 %) |    6 % |                               1.0 · 77 % · 20 % · 2.4 |      13 · 39 % |               checkout 66 %, none 25 %, parking 9 % |        0 |
| 2 lanes, staff only      |       33.5 |       111 |      $5.8K |       $0 |               42.5 (26.6 · 2.4 · 9.5 · 2.8 · 1.2) |                     94 % (13 % · 41 % · 23 % · 16 %) |    8 % |                               2.0 · 44 % · 36 % · 1.4 |      13 · 40 % |                             parking 73 %, none 27 % |        0 |
| 1 sellers per stand      |       33.3 |       109 |      $5.6K |       $0 |               43.9 (25.2 · 2.3 · 9.3 · 5.9 · 1.2) |                     96 % (13 % · 41 % · 27 % · 15 %) |    9 % |                               1.0 · 80 % · 17 % · 2.8 |      11 · 46 % |              checkout 66 %, parking 21 %, none 14 % |        0 |
| 2 sellers per stand      |       33.8 |       113 |      $5.8K |       $0 |               42.1 (25.8 · 0.2 · 9.3 · 5.6 · 1.2) |                     96 % (14 % · 38 % · 29 % · 15 %) |    6 % |                               1.0 · 82 % · 16 % · 2.9 |      22 · 24 % |               checkout 76 %, none 16 %, parking 8 % |        0 |
| 3 sellers per stand      |       33.8 |       113 |      $5.8K |       $0 |               42.2 (25.8 · 0.2 · 9.3 · 5.7 · 1.2) |                     96 % (14 % · 38 % · 29 % · 15 %) |    6 % |                               1.0 · 82 % · 16 % · 3.0 |      26 · 20 % |                            checkout 84 %, none 14 % |        0 |
| 4 sellers per stand      |       33.8 |       113 |      $5.8K |       $0 |               42.2 (25.8 · 0.2 · 9.3 · 5.7 · 1.2) |                     96 % (14 % · 38 % · 29 % · 15 %) |    6 % |                               1.0 · 82 % · 16 % · 3.0 |      26 · 20 % |                            checkout 84 %, none 14 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |    Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | ---------: | -----------------: |
| 2 lanes, staff only |         +0.0 |        +$163 | $384.3K | 2354.0 min |          68.56 min |
| 1 sellers per stand |         -0.3 |         −$43 |       – |          – |                  – |
| 2 sellers per stand |         +0.3 |        +$238 |   $3.7K |   15.4 min |           0.65 min |
| 3 sellers per stand |         +0.3 |        +$238 |  $98.7K |  414.7 min |          17.61 min |
| 4 sellers per stand |         +0.3 |        +$238 |  $2.16M | 9066.8 min |         385.00 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 20 % |     0.0 |      32.0 |       $2.4K |                   $604 |
| egg        |     1.0 | 47 % |     0.1 |      11.5 |        $150 |                   $150 |
| corn       |     2.0 | 27 % |     0.0 |      16.0 |        $471 |                   $236 |
| coffee     |     2.0 | 60 % |     0.3 |      19.3 |        $761 |                   $381 |
| berry      |     2.0 | 45 % |     0.1 |      15.3 |       $1.6K |                   $805 |
| garden     |     1.0 | 43 % |     0.0 |       6.8 |         $68 |                    $68 |
| bakery     |     1.0 | 81 % |     0.3 |      10.0 |        $130 |                   $130 |

## Frozen market at minute 60

Store: checkout 6 + 2nd, extra lanes 0, carts 11 (bays 31), marketing 12, expansion 4.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |         126 (6) |   2 / 4 |    10 |         $4.2K |       1.75 |                 34.3 |                $142.6K |
| egg        |          64 (4) |   2 / 3 |     8 |          $762 |       2.35 |                 25.5 |                 $19.4K |
| corn       |         103 (6) |   1 / 4 |     6 |         $6.8K |       2.81 |                 21.4 |                $146.3K |
| coffee     |         124 (6) |   2 / 4 |    20 |         $9.8K |       1.73 |                 34.6 |                $340.3K |
| berry      |         116 (6) |   1 / 4 |     6 |         $8.4K |       3.21 |                 18.7 |                $157.9K |
| garden     |         136 (6) |   2 / 4 |    24 |         $7.2K |       1.60 |                 37.5 |                $269.0K |
| bakery     |         124 (6) |   2 / 4 |    16 |        $10.7K |       2.48 |                 24.2 |                $257.7K |
| dairy      |         106 (6) |   2 / 4 |    24 |         $9.9K |       1.89 |                 31.8 |                $313.1K |

| Variant                            | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |                       Limit | Walkouts |
| ---------------------------------- | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | --------------------------: | -------: |
| as frozen, staff only              |       43.8 |       208 |     $2.70M |       $0 |               42.9 (28.1 · 0.5 · 9.6 · 3.5 · 1.3) |                     97 % (14 % · 40 % · 27 % · 17 %) |   22 % |                               2.0 · 59 % · 37 % · 2.4 |      26 · 26 % |               parking 100 % |        0 |
| as frozen, player helps            |       44.5 |       211 |     $2.74M |   $19.8K |               41.6 (28.2 · 0.3 · 8.6 · 3.2 · 1.3) |                     97 % (14 % · 39 % · 27 % · 17 %) |   19 % |                               2.0 · 59 % · 37 % · 2.3 |      26 · 24 % |               parking 100 % |        0 |
| as frozen, active player           |       44.3 |       210 |     $2.71M |   $21.3K |               41.8 (28.5 · 0.2 · 8.6 · 3.2 · 1.3) |                     97 % (14 % · 38 % · 27 % · 17 %) |   19 % |                               2.0 · 59 % · 38 % · 2.2 |      26 · 24 % |               parking 100 % |        0 |
| 3 lanes, staff only                |       43.5 |       207 |     $2.68M |       $0 |               43.0 (28.9 · 0.5 · 9.8 · 2.5 · 1.3) |                     96 % (14 % · 40 % · 25 % · 17 %) |   22 % |                               3.0 · 39 % · 44 % · 1.7 |      26 · 26 % |               parking 100 % |        0 |
| 4 lanes, staff only                |       44.3 |       210 |     $2.72M |       $0 |               40.7 (28.0 · 0.5 · 9.7 · 1.3 · 1.3) |                     95 % (14 % · 42 % · 22 % · 17 %) |   18 % |                               4.0 · 30 % · 39 % · 0.9 |      26 · 27 % |               parking 100 % |        0 |
| 2 lanes, slow scanning, staff only |       26.8 |       123 |     $1.58M |       $0 |              66.7 (23.2 · 0.1 · 7.7 · 31.1 · 4.7) |                      99 % (8 % · 24 % · 57 % · 10 %) |   53 % |                              2.0 · 100 % · 0 % · 13.6 |      26 · 16 % |              checkout 100 % |        0 |
| 3 lanes, slow scanning, staff only |       35.3 |       164 |     $2.08M |       $0 |              52.6 (27.4 · 0.2 · 8.8 · 11.5 · 4.7) |                     99 % (11 % · 31 % · 43 % · 14 %) |   38 % |                               3.0 · 90 % · 10 % · 6.3 |      26 · 21 % |              checkout 100 % |        0 |
| 4 lanes, slow scanning, staff only |       39.0 |       183 |     $2.31M |       $0 |               46.6 (27.8 · 0.3 · 9.4 · 4.4 · 4.7) |                     98 % (13 % · 37 % · 33 % · 15 %) |   29 % |                               4.0 · 78 % · 21 % · 2.7 |      26 · 25 % | parking 83 %, checkout 17 % |        0 |
| 1 sellers per stand                |       42.0 |       200 |     $2.60M |       $0 |               44.0 (28.2 · 1.8 · 9.6 · 3.2 · 1.3) |                     98 % (13 % · 42 % · 26 % · 16 %) |   25 % |                               2.0 · 56 % · 39 % · 2.1 |      15 · 44 % |               parking 100 % |        0 |
| 2 sellers per stand                |       44.3 |       211 |     $2.73M |       $0 |               42.8 (28.4 · 0.1 · 9.7 · 3.3 · 1.3) |                     98 % (14 % · 40 % · 27 % · 17 %) |   20 % |                               2.0 · 59 % · 37 % · 2.2 |      30 · 23 % |               parking 100 % |        0 |
| 3 sellers per stand                |       43.5 |       207 |     $2.68M |       $0 |               42.7 (28.4 · 0.1 · 9.7 · 3.4 · 1.3) |                     97 % (14 % · 39 % · 27 % · 17 %) |   21 % |                               2.0 · 59 % · 35 % · 2.3 |      45 · 15 % |                parking 97 % |        0 |
| 4 sellers per stand                |       43.5 |       207 |     $2.68M |       $0 |               42.7 (28.4 · 0.1 · 9.7 · 3.4 · 1.3) |                     97 % (14 % · 39 % · 27 % · 17 %) |   21 % |                               2.0 · 59 % · 35 % · 2.3 |      60 · 12 % |                parking 97 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |    Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | ---------: | -----------------: |
| 3 lanes, staff only |         -0.3 |      −$11.2K | $16.97M |          – |           6.30 min |
| 4 lanes, staff only |         +0.5 |      +$22.7K | $94.39M | 4160.0 min |          35.03 min |
| 1 sellers per stand |         -1.8 |      −$99.2K |       – |          – |                  – |
| 2 sellers per stand |         +0.5 |      +$31.6K |   $1.3K |    0.0 min |           0.00 min |
| 3 sellers per stand |         -0.3 |      −$11.2K | $116.5K |          – |           0.04 min |
| 4 sellers per stand |         -0.3 |      −$11.2K |  $2.61M |          – |           0.97 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 24 % |     0.0 |      34.5 |     $220.5K |                 $55.1K |
| egg        |     2.0 | 22 % |     0.0 |      12.0 |       $9.1K |                  $4.6K |
| corn       |     2.0 | 45 % |     0.1 |      21.5 |     $227.3K |                $113.7K |
| coffee     |     4.0 | 33 % |     0.0 |      47.3 |     $678.3K |                $169.6K |
| berry      |     2.0 | 62 % |     0.1 |      24.3 |     $328.9K |                $164.4K |
| garden     |     4.0 | 16 % |     0.0 |      28.5 |     $498.0K |                $124.5K |
| bakery     |     4.0 | 22 % |     0.0 |      23.5 |     $485.8K |                $121.4K |
| dairy      |     4.0 | 11 % |     0.0 |      16.5 |     $247.1K |                 $61.8K |

## Frozen market at minute 240

Store: checkout 9 + 2nd, extra lanes 1, carts 30 (bays 50), marketing 25, expansion 4.

| Department | Quality (stage) | Sellers | Speed | Primary price | s per item | Items/min per seller | Revenue/min per seller |
| ---------- | --------------: | ------: | ----: | ------------: | ---------: | -------------------: | ---------------------: |
| tomato     |        315 (10) |   2 / 4 |    40 |       $163.3K |       0.47 |                128.5 |                $20.98M |
| egg        |         245 (8) |   2 / 4 |    36 |        $44.6K |       0.69 |                 87.5 |                 $3.90M |
| corn       |         267 (9) |   2 / 4 |    36 |       $138.8K |       0.75 |                 80.0 |                $11.10M |
| coffee     |        302 (10) |   2 / 4 |    44 |       $376.0K |       0.60 |                 99.5 |                $37.41M |
| berry      |         270 (9) |   2 / 4 |    40 |       $154.3K |       0.72 |                 83.4 |                $12.88M |
| garden     |        306 (10) |   2 / 4 |    44 |       $254.0K |       0.66 |                 90.5 |                $22.98M |
| bakery     |         291 (9) |   2 / 4 |    40 |       $196.4K |       0.86 |                 69.6 |                $13.67M |
| dairy      |         261 (9) |   2 / 4 |    40 |       $190.0K |       0.93 |                 64.2 |                $12.20M |

| Variant                            | Orders/min | Items/min | Basket/min | Tips/min | Visit s (walk · stand wait · served · line · pay) | Bays used (arriving · shopping · checkout · leaving) | Missed | Lanes open · busy · idle with line · shoppers in line | Sellers · busy |          Limit | Walkouts |
| ---------------------------------- | ---------: | --------: | ---------: | -------: | ------------------------------------------------: | ---------------------------------------------------: | -----: | ----------------------------------------------------: | -------------: | -------------: | -------: |
| as frozen, staff only              |       76.8 |       445 |   $156.35M |       $0 |               38.1 (30.6 · 0.1 · 3.8 · 2.9 · 0.8) |                     96 % (16 % · 31 % · 29 % · 19 %) |    9 % |                               3.0 · 47 % · 52 % · 3.4 |      30 · 16 % |  parking 100 % |        0 |
| as frozen, player helps            |       77.3 |       448 |   $156.82M |   $2.13M |               38.2 (30.4 · 0.1 · 3.6 · 3.3 · 0.8) |                     96 % (16 % · 31 % · 31 % · 19 %) |    9 % |                               3.0 · 46 % · 52 % · 3.9 |      30 · 15 % |  parking 100 % |        0 |
| as frozen, active player           |       77.5 |       450 |   $157.10M |  $650.1K |               37.9 (30.3 · 0.1 · 3.7 · 3.0 · 0.8) |                     96 % (16 % · 31 % · 30 % · 19 %) |    9 % |                               3.0 · 47 % · 52 % · 3.7 |      30 · 16 % |   parking 99 % |        0 |
| 2 lanes, staff only                |       74.8 |       434 |   $151.36M |       $0 |               40.0 (32.5 · 0.1 · 3.8 · 2.8 · 0.8) |                     98 % (15 % · 30 % · 34 % · 18 %) |   12 % |                               2.0 · 67 % · 32 % · 3.3 |      30 · 16 % |  parking 100 % |        0 |
| 4 lanes, staff only                |       78.5 |       455 |   $158.53M |       $0 |               36.9 (29.8 · 0.1 · 3.8 · 2.3 · 0.8) |                     95 % (16 % · 32 % · 27 % · 19 %) |    7 % |                               4.0 · 38 % · 58 % · 2.8 |      30 · 16 % |   parking 95 % |        0 |
| 2 lanes, slow scanning, staff only |       24.8 |       135 |    $48.22M |       $0 |             108.1 (17.2 · 0.0 · 1.7 · 83.5 · 5.6) |                       100 % (4 % · 9 % · 82 % · 5 %) |   75 % |                              2.0 · 100 % · 0 % · 37.1 |       30 · 4 % | checkout 100 % |        0 |
| 3 lanes, slow scanning, staff only |       34.5 |       195 |    $70.51M |       $0 |              81.4 (23.5 · 0.1 · 2.6 · 49.5 · 5.6) |                      100 % (6 % · 13 % · 72 % · 8 %) |   62 % |                              3.0 · 100 % · 0 % · 29.2 |       30 · 7 % | checkout 100 % |        0 |
| 4 lanes, slow scanning, staff only |       45.0 |       254 |    $89.77M |       $0 |              64.4 (25.3 · 0.1 · 3.0 · 30.6 · 5.5) |                      99 % (9 % · 17 % · 63 % · 11 %) |   49 % |                               4.0 · 99 % · 1 % · 22.7 |       30 · 9 % | checkout 100 % |        0 |
| 1 sellers per stand                |       74.8 |       432 |   $150.75M |       $0 |               39.2 (30.6 · 0.6 · 3.8 · 3.3 · 0.8) |                     96 % (15 % · 32 % · 30 % · 19 %) |   11 % |                               3.0 · 46 % · 52 % · 3.9 |      15 · 31 % |  parking 100 % |        0 |
| 2 sellers per stand                |       76.8 |       445 |   $156.35M |       $0 |               38.1 (30.6 · 0.1 · 3.8 · 2.9 · 0.8) |                     96 % (16 % · 31 % · 29 % · 19 %) |    9 % |                               3.0 · 47 % · 52 % · 3.4 |      30 · 16 % |  parking 100 % |        0 |
| 3 sellers per stand                |       77.0 |       445 |   $156.43M |       $0 |               38.2 (30.5 · 0.1 · 3.8 · 3.0 · 0.8) |                     96 % (16 % · 31 % · 30 % · 19 %) |    9 % |                               3.0 · 47 % · 52 % · 3.6 |      45 · 11 % |  parking 100 % |        0 |
| 4 sellers per stand                |       77.0 |       445 |   $156.43M |       $0 |               38.2 (30.5 · 0.1 · 3.8 · 3.0 · 0.8) |                     96 % (16 % · 31 % · 30 % · 19 %) |    9 % |                               3.0 · 47 % · 52 % · 3.6 |       60 · 8 % |  parking 100 % |        0 |

Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market's basket income.

| Variant             | Δ orders/min | Δ basket/min |   Price |  Payback | Price ÷ income/min |
| ------------------- | -----------: | -----------: | ------: | -------: | -----------------: |
| 2 lanes, staff only |         -2.0 |      −$4.98M |       – |        – |                  – |
| 4 lanes, staff only |         +1.8 |      +$2.18M | $77.42M | 35.5 min |           0.50 min |
| 1 sellers per stand |         -2.0 |      −$5.60M |       – |        – |                  – |
| 2 sellers per stand |         +0.0 |          +$0 |       – |        – |                  – |
| 3 sellers per stand |         +0.3 |      +$79.8K | $115.2K |  1.4 min |           0.00 min |
| 4 sellers per stand |         +0.3 |      +$79.8K |  $2.61M | 32.7 min |           0.02 min |

Per department (staff only, as frozen):

| Department | Sellers | Busy | Waiting | Items/min | Revenue/min | Revenue/min per seller |
| ---------- | ------: | ---: | ------: | --------: | ----------: | ---------------------: |
| tomato     |     4.0 | 17 % |     0.0 |      87.0 |     $25.40M |                 $6.35M |
| egg        |     2.0 | 22 % |     0.0 |      38.5 |      $1.72M |                $859.0K |
| corn       |     4.0 | 11 % |     0.0 |      35.8 |      $7.85M |                 $1.96M |
| coffee     |     4.0 | 22 % |     0.0 |      89.3 |     $46.53M |                $11.63M |
| berry      |     4.0 | 10 % |     0.0 |      35.0 |      $9.75M |                 $2.44M |
| garden     |     4.0 | 18 % |     0.0 |      67.5 |     $33.28M |                 $8.32M |
| bakery     |     4.0 | 17 % |     0.0 |      51.0 |     $21.13M |                 $5.28M |
| dairy      |     4.0 | 15 % |     0.0 |      40.5 |     $10.69M |                 $2.67M |

## Early automation, side by side (final curves)

| Minute | Sales active | Sales automation | Ratio | Orders/min active · automation | Stands limit active · automation | Automation behind by |
| ------ | -----------: | ---------------: | ----: | -----------------------------: | -------------------------------: | -------------------: |
| 5      |         $877 |             $881 | 100 % |                    14.0 · 14.0 |                      34 % · 19 % |             -0.1 min |
| 10     |        $3.2K |            $2.6K |  82 % |                    17.8 · 17.2 |                      15 % · 40 % |              0.9 min |
| 15     |       $11.1K |            $6.9K |  62 % |                    22.0 · 20.2 |                      45 % · 50 % |              2.1 min |
| 20     |       $31.1K |           $19.4K |  62 % |                    30.2 · 27.8 |                      23 % · 20 % |              1.9 min |
| 30     |      $391.0K |          $298.0K |  76 % |                    34.1 · 32.6 |                      10 % · 10 % |              1.1 min |
| 45     |       $6.33M |           $4.54M |  72 % |                    35.1 · 34.0 |                        0 % · 0 % |              1.8 min |
| 60     |      $35.70M |          $30.49M |  85 % |                    40.6 · 39.1 |                        0 % · 0 % |              2.1 min |

- 5 min, quality/sellers/speed: active tomato 3/1/1, egg 1/1/1, corn 1/1/1; automation tomato 3/1/1, egg 1/1/1, corn 1/1/1
- 10 min, quality/sellers/speed: active tomato 8/1/4, egg 4/1/2, corn 2/1/1; automation tomato 5/1/5, egg 4/1/4, corn 2/1/1
- 15 min, quality/sellers/speed: active tomato 10/2/10, egg 4/1/6, corn 2/1/6, coffee 1/1/1, berry 1/1/1; automation tomato 10/1/6, egg 5/1/8, corn 3/1/1
- 20 min, quality/sellers/speed: active tomato 17/2/10, egg 5/1/6, corn 4/1/6, coffee 10/1/7, berry 7/1/7, garden 1/1/1, bakery 1/1/1; automation tomato 11/1/6, egg 5/2/8, corn 4/1/5, coffee 8/1/1, berry 10/1/1
- 30 min, quality/sellers/speed: active tomato 61/2/10, egg 18/2/12, corn 46/1/6, coffee 33/2/12, berry 33/1/7, garden 34/1/5, bakery 50/1/9, dairy 32/1/1; automation tomato 62/1/6, egg 13/2/8, corn 45/1/5, coffee 43/2/10, berry 33/1/1, garden 8/1/1, bakery 33/1/1, dairy 27/1/1
- 45 min, quality/sellers/speed: active tomato 106/2/10, egg 39/2/12, corn 72/1/6, coffee 78/2/12, berry 80/1/7, garden 98/1/5, bakery 97/2/20, dairy 58/1/1; automation tomato 97/1/6, egg 37/2/8, corn 75/1/5, coffee 78/2/10, berry 75/1/1, garden 100/2/24, bakery 84/2/11, dairy 57/1/1
- 60 min, quality/sellers/speed: active tomato 132/2/10, egg 62/2/12, corn 103/1/6, coffee 128/2/12, berry 118/1/7, garden 132/2/28, bakery 120/2/20, dairy 102/2/24; automation tomato 130/1/6, egg 61/2/8, corn 103/1/5, coffee 117/2/10, berry 113/2/12, garden 129/2/24, bakery 116/2/11, dairy 100/1/1
