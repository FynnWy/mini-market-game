# AP2 simulation report (production code, economy revision 2)

Production engine, layout 7, `economy: "ap2"`, rollout 2 (8 departments, 15 stands), 50 ms steps.
No mocks: prices, service, purchases (x1) and goal rewards are the shipped code.
Windows are the last five minutes before each checkpoint (or since the previous one).

## Active, goal rewards claimed

| Minute |    Sales |  Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | -------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $877 |     $110 |       $198 |      15 % |       14.0 |            11 (11) |        18 / 57 s |       52 % |        39 % / – |         41 % |               1.2 |        27 % |       34 % |           30 % |        0 |
| 10     |   $3,202 |     $685 |       $578 |       8 % |       17.6 |            28 (28) |         7 / 42 s |       67 % |        64 % / – |         50 % |               1.4 |        15 % |       37 % |           22 % |        0 |
| 20     |   $28.1K |   $1,535 |     $3,436 |       0 % |       29.8 |            59 (59) |         4 / 16 s |       79 % |        58 % / – |         35 % |               1.6 |        25 % |       27 % |            3 % |        0 |
| 30     |  $375.3K |  $124.8K |     $75.1K |       0 % |       33.0 |          179 (179) |         0 / 11 s |       98 % |        70 % / – |         31 % |               1.2 |         4 % |       59 % |            1 % |        0 |
| 60     |  $39.18M |   $1.37M |     $2.62M |       1 % |       43.2 |            72 (72) |         3 / 14 s |      100 % |     26 % / 62 % |         24 % |               0.2 |         0 % |       21 % |            3 % |        0 |
| 120    | $650.00M |   $7.77M |    $21.24M |       1 % |       56.4 |            39 (39) |         6 / 19 s |      100 % |     33 % / 55 % |         31 % |               0.5 |         0 % |       24 % |            8 % |        0 |
| 240    |   $9.11B |  $40.27M |   $156.57M |       0 % |       76.0 |            25 (25) |         8 / 29 s |      100 % |     21 % / 65 % |         16 % |               0.0 |         0 % |        6 % |           13 % |        0 |
| 480    |  $91.54B | $165.27M |   $561.89M |       1 % |       77.4 |            11 (11) |        27 / 53 s |      100 % |     11 % / 64 % |         15 % |               0.0 |         0 % |        7 % |           41 % |        0 |

| Minute |                                                                                                                                                Departments: quality (stage) / sellers per stand / speed |                                                                            Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -------------------------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                             tomato 3 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |          checkout 1, helpers 1, carts 2, marketing 0, expansion 0, extra lanes 0 |     4 |       $36 |               $600 |            $11 / $0 |
| 10     |                                                                                                                                             tomato 8 (1) / 1 / 4, egg 4 (1) / 1 / 2, corn 2 (1) / 1 / 1 |          checkout 2, helpers 1, carts 4, marketing 3, expansion 1, extra lanes 0 |     6 |       $36 |               $600 |            $79 / $0 |
| 20     |                                                   tomato 17 (2) / 2 / 10, egg 5 (1) / 1 / 8, corn 3 (1) / 1 / 6, coffee 10 (2) / 1 / 6, berry 6 (1) / 1 / 1, garden 1 (1) / 1 / 1, bakery 1 (1) / 1 / 1 |          checkout 5, helpers 3, carts 6, marketing 8, expansion 3, extra lanes 0 |    11 |      $134 |               $780 |         $221 / $330 |
| 30     |                      tomato 62 (4) / 2 / 12, egg 18 (2) / 1 / 8, corn 43 (3) / 1 / 6, coffee 32 (3) / 1 / 6, berry 42 (3) / 2 / 15, garden 25 (3) / 1 / 1, bakery 45 (3) / 2 / 15, dairy 30 (3) / 1 / 1 |          checkout 5, helpers 4, carts 7, marketing 8, expansion 4, extra lanes 0 |    16 |    $1,584 |             $18.7K |       $210 / $30.5K |
| 60     |            tomato 131 (6) / 2 / 12, egg 64 (4) / 1 / 8, corn 104 (6) / 1 / 6, coffee 132 (6) / 2 / 18, berry 115 (6) / 2 / 15, garden 135 (6) / 2 / 28, bakery 124 (6) / 2 / 15, dairy 106 (6) / 2 / 24 |   checkout 6 + 2nd, helpers 6, carts 11, marketing 8, expansion 4, extra lanes 0 |    28 |    $29.5K |            $299.0K |   $237.9K / $570.3K |
| 120    |          tomato 221 (8) / 2 / 12, egg 163 (7) / 2 / 20, corn 179 (7) / 1 / 6, coffee 208 (8) / 2 / 18, berry 195 (7) / 2 / 15, garden 215 (8) / 2 / 28, bakery 204 (8) / 2 / 15, dairy 183 (7) / 2 / 24 | checkout 7 + 2nd, helpers 10, carts 21, marketing 15, expansion 4, extra lanes 0 |    47 |   $191.7K |             $4.68M |     $4.51M / $6.57M |
| 240    |      tomato 315 (10) / 2 / 40, egg 247 (8) / 2 / 36, corn 267 (9) / 2 / 36, coffee 301 (10) / 2 / 44, berry 273 (9) / 2 / 36, garden 309 (10) / 2 / 44, bakery 289 (9) / 2 / 40, dairy 262 (9) / 2 / 40 | checkout 8 + 2nd, helpers 17, carts 30, marketing 22, expansion 4, extra lanes 1 |    84 |   $865.4K |            $80.55M |   $29.76M / $39.46M |
| 480    | tomato 400 (12) / 2 / 40, egg 340 (10) / 2 / 40, corn 347 (10) / 2 / 44, coffee 375 (11) / 2 / 48, berry 351 (11) / 2 / 40, garden 391 (11) / 2 / 48, bakery 368 (11) / 2 / 48, dairy 352 (11) / 2 / 48 | checkout 9 + 2nd, helpers 20, carts 30, marketing 22, expansion 4, extra lanes 2 |   135 |    $2.74M |           $579.28M |  $57.78M / $141.89M |

## Active, no department goal rewards

| Minute |    Sales | Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | ------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $877 |    $110 |       $198 |      15 % |       14.0 |            11 (11) |        18 / 57 s |       52 % |        39 % / – |         41 % |               1.2 |        27 % |       34 % |           30 % |        0 |
| 10     |   $2,823 |    $110 |       $381 |      12 % |       17.8 |            17 (17) |        14 / 42 s |       70 % |        63 % / – |         50 % |               0.8 |        10 % |       29 % |           34 % |        0 |
| 20     |   $19.6K |    $535 |     $2,530 |       0 % |       27.8 |            50 (50) |         6 / 21 s |       86 % |        56 % / – |         48 % |               1.9 |        24 % |       35 % |            1 % |        0 |
| 30     |  $200.5K |    $810 |     $28.0K |       0 % |       33.4 |          145 (145) |         1 / 14 s |       98 % |        70 % / – |         34 % |               1.1 |        14 % |       49 % |            5 % |        0 |
| 60     |  $19.16M |    $810 |     $1.62M |       0 % |       37.4 |          102 (102) |         2 / 15 s |      100 % |     20 % / 49 % |         34 % |               0.8 |         0 % |       27 % |            3 % |        0 |
| 120    | $409.42M |    $810 |    $12.57M |       1 % |       52.6 |            56 (56) |         2 / 17 s |      100 % |     26 % / 53 % |         30 % |               0.3 |         0 % |       25 % |           13 % |        0 |
| 240    |   $7.42B |    $810 |   $128.76M |       0 % |       77.8 |            31 (31) |         9 / 28 s |      100 % |     11 % / 63 % |         16 % |               0.0 |         0 % |       17 % |           10 % |        0 |
| 480    |  $87.65B |    $810 |   $575.74M |       0 % |       79.2 |              7 (7) |        45 / 66 s |      100 % |     14 % / 71 % |         14 % |               0.0 |         0 % |       21 % |           42 % |        0 |

| Minute |                                                                                                                                                Departments: quality (stage) / sellers per stand / speed |                                                                            Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -------------------------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                             tomato 3 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |          checkout 1, helpers 1, carts 2, marketing 0, expansion 0, extra lanes 0 |     4 |       $36 |               $600 |            $11 / $0 |
| 10     |                                                                                                                                             tomato 5 (1) / 1 / 1, egg 5 (1) / 1 / 1, corn 2 (1) / 1 / 1 |          checkout 2, helpers 1, carts 4, marketing 3, expansion 1, extra lanes 0 |     6 |       $36 |               $600 |            $11 / $0 |
| 20     |                                                                                                tomato 14 (2) / 1 / 4, egg 5 (1) / 1 / 3, corn 6 (1) / 1 / 8, coffee 10 (2) / 1 / 1, berry 7 (1) / 1 / 1 |          checkout 5, helpers 2, carts 7, marketing 6, expansion 2, extra lanes 0 |    10 |      $134 |               $720 |          $17 / $219 |
| 30     |                       tomato 44 (3) / 2 / 12, egg 13 (2) / 1 / 3, corn 26 (3) / 1 / 8, coffee 27 (3) / 2 / 11, berry 33 (3) / 1 / 1, garden 14 (2) / 1 / 1, bakery 28 (3) / 1 / 1, dairy 25 (3) / 1 / 1 |          checkout 5, helpers 3, carts 7, marketing 6, expansion 4, extra lanes 0 |    14 |      $922 |             $17.3K |     $1,210 / $15.5K |
| 60     |                tomato 116 (6) / 2 / 12, egg 47 (3) / 1 / 3, corn 96 (5) / 1 / 8, coffee 100 (6) / 2 / 11, berry 101 (6) / 1 / 1, garden 117 (6) / 2 / 28, bakery 111 (6) / 2 / 10, dairy 96 (5) / 1 / 1 |   checkout 6 + 2nd, helpers 5, carts 10, marketing 6, expansion 4, extra lanes 0 |    24 |    $26.5K |            $213.2K |   $106.6K / $235.1K |
| 120    |          tomato 203 (8) / 2 / 12, egg 157 (7) / 2 / 24, corn 172 (7) / 1 / 8, coffee 195 (7) / 2 / 11, berry 178 (7) / 2 / 12, garden 200 (8) / 2 / 28, bakery 195 (7) / 2 / 10, dairy 168 (7) / 2 / 28 |  checkout 7 + 2nd, helpers 9, carts 19, marketing 13, expansion 4, extra lanes 0 |    43 |   $141.0K |             $2.69M |    $434.8K / $2.91M |
| 240    |       tomato 306 (10) / 2 / 40, egg 237 (8) / 2 / 36, corn 259 (9) / 2 / 36, coffee 295 (9) / 3 / 40, berry 266 (9) / 2 / 36, garden 301 (10) / 2 / 44, bakery 283 (9) / 2 / 40, dairy 255 (9) / 2 / 40 | checkout 8 + 2nd, helpers 17, carts 30, marketing 26, expansion 4, extra lanes 2 |    80 |   $843.3K |            $53.70M |        $18.79M / $0 |
| 480    | tomato 400 (12) / 2 / 40, egg 340 (10) / 2 / 40, corn 343 (10) / 2 / 44, coffee 375 (11) / 3 / 48, berry 350 (11) / 2 / 40, garden 387 (11) / 2 / 48, bakery 362 (11) / 2 / 48, dairy 354 (11) / 2 / 48 | checkout 8 + 2nd, helpers 20, carts 30, marketing 26, expansion 4, extra lanes 2 |   133 |    $2.70M |           $579.28M |  $323.21M / $44.76M |

## Automation, goal rewards claimed

| Minute |    Sales |  Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | -------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $881 |     $110 |       $199 |      15 % |       14.0 |            11 (11) |        19 / 69 s |       58 % |        40 % / – |         42 % |               1.2 |        26 % |       37 % |           24 % |        0 |
| 10     |   $2,628 |     $610 |       $449 |       0 % |       17.2 |            23 (23) |        11 / 41 s |       56 % |        61 % / – |         60 % |               1.8 |        23 % |       40 % |            0 % |        0 |
| 20     |   $20.0K |   $1,535 |     $2,668 |       0 % |       27.8 |            52 (52) |         4 / 23 s |       85 % |        58 % / – |         41 % |               1.4 |        20 % |       25 % |            0 % |        0 |
| 30     |  $336.3K |  $124.8K |     $70.1K |       0 % |       33.2 |          172 (172) |         1 / 11 s |       96 % |        68 % / – |         43 % |               1.5 |         3 % |       63 % |            3 % |        0 |
| 60     |  $31.27M |   $1.37M |     $2.16M |       0 % |       40.6 |            74 (74) |         3 / 18 s |      100 % |     24 % / 49 % |         36 % |               0.9 |         0 % |       33 % |            2 % |        0 |
| 120    | $540.35M |   $7.77M |    $17.21M |       0 % |       55.0 |            48 (48) |         5 / 39 s |      100 % |     35 % / 54 % |         30 % |               0.3 |         0 % |       14 % |            1 % |        0 |
| 240    |   $8.08B |  $40.27M |   $132.18M |       1 % |       77.2 |            29 (29) |        11 / 26 s |      100 % |     20 % / 65 % |         16 % |               0.0 |         0 % |       13 % |            5 % |        0 |
| 480    |  $87.80B | $165.27M |   $585.46M |       0 % |       78.0 |              7 (7) |        42 / 50 s |      100 % |     14 % / 67 % |         15 % |               0.0 |         0 % |       16 % |            2 % |        0 |

| Minute |                                                                                                                                                Departments: quality (stage) / sellers per stand / speed |                                                                            Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -------------------------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                             tomato 3 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |          checkout 1, helpers 1, carts 2, marketing 0, expansion 0, extra lanes 0 |     4 |       $36 |               $600 |            $15 / $0 |
| 10     |                                                                                                                                             tomato 5 (1) / 1 / 5, egg 4 (1) / 1 / 4, corn 2 (1) / 1 / 1 |          checkout 2, helpers 1, carts 4, marketing 2, expansion 1, extra lanes 0 |     6 |       $36 |               $600 |           $101 / $0 |
| 20     |                                                                         tomato 14 (2) / 1 / 6, egg 5 (1) / 2 / 8, corn 4 (1) / 1 / 4, coffee 10 (2) / 1 / 1, berry 10 (2) / 1 / 1, garden 1 (1) / 1 / 1 |          checkout 5, helpers 3, carts 5, marketing 2, expansion 3, extra lanes 0 |    10 |      $157 |               $720 |         $247 / $393 |
| 30     |                        tomato 65 (4) / 1 / 6, egg 18 (2) / 2 / 8, corn 38 (3) / 1 / 4, coffee 37 (3) / 1 / 3, berry 35 (3) / 1 / 1, garden 13 (2) / 1 / 1, bakery 43 (3) / 2 / 13, dairy 30 (3) / 1 / 1 |          checkout 5, helpers 4, carts 7, marketing 8, expansion 4, extra lanes 0 |    16 |    $1,656 |             $18.7K |       $345 / $25.5K |
| 60     |               tomato 124 (6) / 1 / 6, egg 64 (4) / 2 / 8, corn 101 (6) / 1 / 4, coffee 120 (6) / 2 / 20, berry 110 (6) / 1 / 1, garden 128 (6) / 2 / 24, bakery 119 (6) / 2 / 13, dairy 102 (6) / 1 / 1 |   checkout 6 + 2nd, helpers 6, carts 11, marketing 8, expansion 4, extra lanes 0 |    27 |    $28.3K |            $250.9K |    $255.1K / $1.94M |
| 120    |           tomato 217 (8) / 2 / 29, egg 162 (7) / 2 / 8, corn 177 (7) / 1 / 4, coffee 202 (8) / 2 / 20, berry 194 (7) / 2 / 12, garden 206 (8) / 2 / 24, bakery 200 (8) / 2 / 13, dairy 174 (7) / 2 / 28 | checkout 7 + 2nd, helpers 10, carts 21, marketing 13, expansion 4, extra lanes 0 |    47 |   $188.0K |             $4.37M |     $1.18M / $7.35M |
| 240    |       tomato 310 (10) / 2 / 44, egg 250 (9) / 2 / 36, corn 263 (9) / 2 / 36, coffee 297 (9) / 2 / 40, berry 270 (9) / 2 / 36, garden 302 (10) / 2 / 44, bakery 285 (9) / 2 / 40, dairy 260 (9) / 2 / 40 | checkout 8 + 2nd, helpers 17, carts 30, marketing 24, expansion 4, extra lanes 1 |    83 |   $846.0K |            $54.53M |  $14.20M / $150.73M |
| 480    | tomato 400 (12) / 2 / 44, egg 339 (10) / 2 / 40, corn 341 (10) / 2 / 40, coffee 376 (11) / 2 / 48, berry 352 (11) / 2 / 40, garden 386 (11) / 2 / 48, bakery 363 (11) / 2 / 48, dairy 353 (11) / 2 / 48 | checkout 8 + 2nd, helpers 20, carts 30, marketing 24, expansion 4, extra lanes 2 |   135 |    $2.71M |           $579.28M | $280.32M / $103.48M |

## AP3C demand and capacity (docs/AP3C_GROWING_DEMAND.md §9)

### Active, goal rewards claimed

| Minute | Orders/min | Items/min | Items/order | Demand D | Cars/min | Missed | Free bays | Lanes open | Lanes busy | Lane idle, line waiting | Bays held: arriving · shopping · checkout · leaving |                                 Limiting stage (share of seconds) |
| ------ | ---------: | --------: | ----------: | -------: | -------: | -----: | --------: | ---------: | ---------: | ----------------------: | --------------------------------------------------: | ----------------------------------------------------------------: |
| 5      |       14.0 |        22 |         1.6 |       20 |       20 |   23 % |      12 % |        1.0 |       50 % |                    14 % |                           17 % · 33 % · 20 % · 18 % | stands 34 %, supply 34 %, parking 17 %, demand 10 %, checkout 5 % |
| 10     |       17.6 |        38 |         2.1 |       23 |       23 |   18 % |       9 % |        1.0 |       79 % |                    12 % |                           15 % · 38 % · 22 % · 16 % | parking 39 %, supply 22 %, demand 16 %, stands 15 %, checkout 8 % |
| 20     |       29.8 |        88 |         2.9 |       30 |       30 |   11 % |       6 % |        1.0 |       80 % |                    16 % |                           14 % · 40 % · 26 % · 15 % |   checkout 43 %, stands 19 %, demand 14 %, supply 11 %, none 11 % |
| 30     |       33.0 |       126 |         3.8 |       41 |       41 |   27 % |       2 % |        1.0 |       88 % |                    12 % |                           12 % · 40 % · 33 % · 13 % |                                       checkout 81 %, parking 19 % |
| 60     |       43.2 |       205 |         4.8 |       44 |       44 |   10 % |       5 % |        2.0 |       59 % |                    25 % |                           14 % · 38 % · 27 % · 16 % |                                                      parking 97 % |
| 120    |       56.4 |       287 |         5.1 |       58 |       58 |   11 % |       3 % |        2.0 |       60 % |                    30 % |                           14 % · 40 % · 27 % · 16 % |                                                      parking 97 % |
| 240    |       76.0 |       438 |         5.8 |       73 |       74 |    4 % |       5 % |        3.0 |       48 % |                    35 % |                           15 % · 31 % · 30 % · 19 % |                                           none 78 %, parking 22 % |
| 480    |       77.4 |       482 |         6.2 |       76 |       76 |    4 % |       6 % |        4.0 |       39 % |                    28 % |                           16 % · 31 % · 28 % · 19 % |                                           none 78 %, parking 22 % |

Sellers per department (all its stands, mean) and the share of them serving; "all" is every seller in the market.

| Minute |       All |   tomato |      egg |     corn |   coffee |    berry |   garden |   bakery |    dairy |
| ------ | --------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: |
| 5      |  2 · 41 % | 1 · 40 % | 1 · 40 % | 0 · 44 % |        – |        – |        – |        – |        – |
| 10     |  4 · 50 % | 2 · 42 % | 1 · 56 % | 1 · 58 % |        – |        – |        – |        – |        – |
| 20     | 11 · 35 % | 4 · 21 % | 1 · 43 % | 1 · 33 % | 2 · 50 % | 2 · 46 % | 0 · 39 % |  0 · 0 % |        – |
| 30     | 18 · 31 % | 4 · 18 % | 1 · 33 % | 2 · 33 % | 2 · 47 % | 4 · 16 % | 1 · 30 % | 2 · 48 % | 2 · 52 % |
| 60     | 27 · 24 % | 4 · 22 % | 1 · 46 % | 2 · 46 % | 4 · 31 % | 4 · 20 % | 4 · 14 % | 4 · 25 % | 4 · 13 % |
| 120    | 28 · 31 % | 4 · 33 % | 2 · 30 % | 2 · 57 % | 4 · 45 % | 4 · 21 % | 4 · 21 % | 4 · 33 % | 4 · 19 % |
| 240    | 30 · 16 % | 4 · 17 % | 2 · 20 % | 4 · 11 % | 4 · 26 % | 4 · 11 % | 4 · 18 % | 4 · 14 % | 4 · 14 % |
| 480    | 30 · 15 % | 4 · 16 % | 2 · 24 % |  4 · 8 % | 4 · 19 % | 4 · 11 % | 4 · 16 % | 4 · 13 % | 4 · 16 % |

### Active, no department goal rewards

| Minute | Orders/min | Items/min | Items/order | Demand D | Cars/min | Missed | Free bays | Lanes open | Lanes busy | Lane idle, line waiting | Bays held: arriving · shopping · checkout · leaving |                                 Limiting stage (share of seconds) |
| ------ | ---------: | --------: | ----------: | -------: | -------: | -----: | --------: | ---------: | ---------: | ----------------------: | --------------------------------------------------: | ----------------------------------------------------------------: |
| 5      |       14.0 |        22 |         1.6 |       20 |       20 |   23 % |      12 % |        1.0 |       50 % |                    14 % |                           17 % · 33 % · 20 % · 18 % | stands 34 %, supply 34 %, parking 17 %, demand 10 %, checkout 5 % |
| 10     |       17.8 |        36 |         2.0 |       22 |       22 |   14 % |      10 % |        1.0 |       79 % |                     8 % |                           15 % · 31 % · 27 % · 17 % |             parking 44 %, checkout 23 %, demand 19 %, supply 14 % |
| 20     |       27.8 |        76 |         2.7 |       30 |       30 |   17 % |       5 % |        1.0 |       74 % |                    18 % |                           14 % · 42 % · 24 % · 15 % |              parking 40 %, checkout 34 %, supply 16 %, demand 8 % |
| 30     |       33.4 |       127 |         3.8 |       37 |       37 |   18 % |       2 % |        1.0 |       88 % |                    12 % |                           12 % · 41 % · 32 % · 13 % |                                        checkout 93 %, parking 7 % |
| 60     |       37.4 |       177 |         4.7 |       40 |       40 |   13 % |       4 % |        2.0 |       49 % |                    27 % |                           13 % · 45 % · 23 % · 15 % |                                                     parking 100 % |
| 120    |       52.6 |       265 |         5.0 |       54 |       54 |   10 % |       3 % |        2.0 |       55 % |                    30 % |                           14 % · 41 % · 26 % · 16 % |                                                     parking 100 % |
| 240    |       77.8 |       451 |         5.8 |       81 |       81 |    7 % |       5 % |        4.0 |       39 % |                    29 % |                           16 % · 32 % · 27 % · 20 % |                                           parking 90 %, none 10 % |
| 480    |       79.2 |       491 |         6.2 |       84 |       84 |   11 % |       4 % |        4.0 |       42 % |                    28 % |                           16 % · 32 % · 29 % · 20 % |                                                     parking 100 % |

Sellers per department (all its stands, mean) and the share of them serving; "all" is every seller in the market.

| Minute |       All |   tomato |      egg |     corn |   coffee |    berry |   garden |   bakery |    dairy |
| ------ | --------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: |
| 5      |  2 · 41 % | 1 · 40 % | 1 · 40 % | 0 · 44 % |        – |        – |        – |        – |        – |
| 10     |  3 · 50 % | 1 · 34 % | 1 · 60 % | 1 · 57 % |        – |        – |        – |        – |        – |
| 20     |  7 · 48 % | 2 · 46 % | 1 · 58 % | 1 · 60 % | 2 · 42 % | 1 · 41 % |        – |        – |        – |
| 30     | 18 · 34 % | 4 · 19 % | 1 · 50 % | 2 · 34 % | 4 · 19 % | 2 · 55 % | 1 · 52 % | 2 · 46 % | 2 · 43 % |
| 60     | 23 · 34 % | 4 · 21 % | 1 · 43 % | 2 · 45 % | 4 · 34 % | 2 · 39 % | 4 · 12 % | 4 · 34 % | 2 · 86 % |
| 120    | 28 · 30 % | 4 · 32 % | 2 · 24 % | 2 · 48 % | 4 · 54 % | 4 · 22 % | 4 · 18 % | 4 · 35 % | 4 · 13 % |
| 240    | 32 · 16 % | 4 · 17 % | 2 · 20 % | 4 · 12 % | 6 · 18 % | 4 · 13 % | 4 · 21 % | 4 · 16 % | 4 · 14 % |
| 480    | 32 · 14 % | 4 · 17 % | 2 · 26 % |  4 · 8 % | 6 · 13 % | 4 · 10 % | 4 · 16 % | 4 · 12 % | 4 · 17 % |

### Automation, goal rewards claimed

| Minute | Orders/min | Items/min | Items/order | Demand D | Cars/min | Missed | Free bays | Lanes open | Lanes busy | Lane idle, line waiting | Bays held: arriving · shopping · checkout · leaving |                                 Limiting stage (share of seconds) |
| ------ | ---------: | --------: | ----------: | -------: | -------: | -----: | --------: | ---------: | ---------: | ----------------------: | --------------------------------------------------: | ----------------------------------------------------------------: |
| 5      |       14.0 |        22 |         1.6 |       20 |       20 |   22 % |      11 % |        1.0 |       54 % |                    15 % |                           17 % · 33 % · 20 % · 18 % | supply 44 %, parking 22 %, stands 19 %, demand 10 %, checkout 5 % |
| 10     |       17.2 |        35 |         2.0 |       22 |       22 |   17 % |       7 % |        1.0 |       78 % |                    14 % |                           14 % · 41 % · 21 % · 16 % |                            parking 44 %, stands 40 %, demand 13 % |
| 20     |       27.8 |        75 |         2.7 |       26 |       26 |    6 % |       7 % |        1.0 |       76 % |                    18 % |                           14 % · 39 % · 24 % · 16 % |     none 58 %, stands 18 %, supply 10 %, checkout 6 %, demand 5 % |
| 30     |       33.2 |       126 |         3.8 |       40 |       40 |   27 % |       1 % |        1.0 |       88 % |                    12 % |                           12 % · 45 % · 29 % · 13 % |                                       checkout 71 %, parking 29 % |
| 60     |       40.6 |       191 |         4.7 |       43 |       44 |   17 % |       4 % |        2.0 |       54 % |                    24 % |                           13 % · 44 % · 24 % · 15 % |                                                     parking 100 % |
| 120    |       55.0 |       279 |         5.1 |       54 |       54 |    7 % |       4 % |        2.0 |       61 % |                    29 % |                           13 % · 40 % · 26 % · 16 % |                                            parking 91 %, none 9 % |
| 240    |       77.2 |       447 |         5.8 |       77 |       77 |    6 % |       4 % |        3.0 |       51 % |                    32 % |                           16 % · 31 % · 30 % · 19 % |                                            parking 91 %, none 9 % |
| 480    |       78.0 |       488 |         6.3 |       80 |       80 |    8 % |       5 % |        4.0 |       43 % |                    30 % |                           16 % · 32 % · 28 % · 19 % |                                                     parking 100 % |

Sellers per department (all its stands, mean) and the share of them serving; "all" is every seller in the market.

| Minute |       All |   tomato |      egg |     corn |   coffee |    berry |   garden |   bakery |    dairy |
| ------ | --------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: |
| 5      |  2 · 42 % | 1 · 43 % | 1 · 41 % | 0 · 46 % |        – |        – |        – |        – |        – |
| 10     |  3 · 60 % | 1 · 48 % | 1 · 65 % | 1 · 67 % |        – |        – |        – |        – |        – |
| 20     |  8 · 41 % | 2 · 45 % | 2 · 34 % | 1 · 58 % | 1 · 39 % | 1 · 34 % |  0 · 0 % |        – |        – |
| 30     | 15 · 43 % | 2 · 48 % | 2 · 18 % | 2 · 33 % | 2 · 58 % | 2 · 45 % | 1 · 22 % | 2 · 55 % | 2 · 56 % |
| 60     | 22 · 36 % | 2 · 55 % | 2 · 20 % | 2 · 47 % | 4 · 25 % | 2 · 59 % | 4 · 17 % | 4 · 28 % | 2 · 69 % |
| 120    | 28 · 30 % | 4 · 14 % | 2 · 55 % | 2 · 63 % | 4 · 37 % | 4 · 25 % | 4 · 24 % | 4 · 40 % | 4 · 15 % |
| 240    | 30 · 16 % | 4 · 13 % | 2 · 21 % | 4 · 11 % | 4 · 26 % | 4 · 13 % | 4 · 19 % | 4 · 16 % | 4 · 14 % |
| 480    | 30 · 15 % | 4 · 14 % | 2 · 27 % |  4 · 9 % | 4 · 19 % | 4 · 10 % | 4 · 17 % | 4 · 13 % | 4 · 16 % |

### Store capacity purchases (active run, rewards claimed)

| Purchase      | Level | Bought |   Price | Income/min then | Price ÷ income/min |
| ------------- | ----: | -----: | ------: | --------------: | -----------------: |
| cashier       |     1 |   1:14 |    $150 |            $165 |           0.91 min |
| carts         |     1 |   2:17 |     $70 |            $237 |           0.30 min |
| carts         |     2 |   3:00 |    $102 |            $133 |           0.77 min |
| carts         |     3 |   6:03 |    $148 |            $250 |           0.59 min |
| carts         |     4 |   6:43 |    $214 |            $340 |           0.63 min |
| customers     |     1 |   7:25 |     $80 |            $380 |           0.21 min |
| customers     |     2 |   7:38 |    $116 |            $425 |           0.27 min |
| customers     |     3 |   8:14 |    $169 |            $414 |           0.41 min |
| cashier       |     2 |   8:39 |    $225 |            $493 |           0.46 min |
| cashier       |     3 |  11:32 |    $338 |            $849 |           0.40 min |
| carts         |     5 |  13:00 |    $310 |          $2,291 |           0.14 min |
| carts         |     6 |  13:18 |    $449 |          $2,002 |           0.22 min |
| cashier       |     4 |  16:09 |    $507 |          $2,138 |           0.24 min |
| cashier       |     5 |  17:36 |    $760 |          $2,694 |           0.28 min |
| customers     |     4 |  18:21 |    $244 |          $3,143 |           0.08 min |
| customers     |     5 |  18:30 |    $354 |          $3,143 |           0.11 min |
| customers     |     6 |  18:32 |    $513 |          $3,219 |           0.16 min |
| customers     |     7 |  18:42 |    $744 |          $4,283 |           0.17 min |
| customers     |     8 |  19:11 |  $1,079 |          $4,676 |           0.23 min |
| carts         |     7 |  20:59 |    $651 |          $6,083 |           0.11 min |
| cashier       |     6 |  40:34 | $128.1K |         $410.9K |           0.31 min |
| carts         |     8 |  42:24 | $128.1K |         $715.8K |           0.18 min |
| carts         |     9 |  43:23 | $233.7K |         $797.0K |           0.29 min |
| secondCashier |     1 |  46:41 | $384.3K |          $1.67M |           0.23 min |
| carts         |    10 |  47:15 | $426.2K |          $1.68M |           0.25 min |
| carts         |    11 |  53:20 | $777.4K |          $2.33M |           0.33 min |
| carts         |    12 | 1:03 h |  $1.20M |          $3.08M |           0.39 min |
| carts         |    13 | 1:09 h |  $1.55M |          $3.90M |           0.40 min |
| carts         |    14 | 1:10 h |  $2.01M |          $4.63M |           0.43 min |
| cashier       |     7 | 1:15 h | $575.6K |          $6.00M |           0.10 min |
| carts         |    15 | 1:15 h |  $2.60M |          $6.00M |           0.43 min |
| carts         |    16 | 1:22 h |  $3.37M |          $6.71M |           0.50 min |
| customers     |     9 | 1:22 h |  $1,564 |          $6.89M |           0.00 min |
| customers     |    10 | 1:22 h |  $2,267 |          $6.89M |           0.00 min |
| customers     |    11 | 1:22 h | $128.1K |          $6.89M |           0.02 min |
| customers     |    12 | 1:22 h | $575.6K |          $6.89M |           0.08 min |
| customers     |    13 | 1:23 h |  $1.55M |          $6.60M |           0.23 min |
| customers     |    14 | 1:23 h |  $2.01M |          $7.03M |           0.29 min |
| customers     |    15 | 1:23 h |  $2.60M |          $7.54M |           0.34 min |
| carts         |    17 | 1:29 h |  $4.37M |          $8.22M |           0.53 min |
| carts         |    18 | 1:41 h |  $5.66M |         $12.15M |           0.47 min |
| carts         |    19 | 1:44 h |  $7.33M |         $13.92M |           0.53 min |
| carts         |    20 | 1:50 h |  $9.50M |         $14.39M |           0.66 min |
| carts         |    21 | 1:54 h | $10.76M |         $19.44M |           0.55 min |
| cashier       |     8 | 2:00 h |  $1.55M |         $21.20M |           0.07 min |
| carts         |    22 | 2:00 h | $12.20M |         $19.35M |           0.63 min |
| carts         |    23 | 2:07 h | $13.82M |         $23.65M |           0.58 min |
| carts         |    24 | 2:12 h | $15.66M |         $24.49M |           0.64 min |
| carts         |    25 | 2:22 h | $17.74M |         $26.16M |           0.68 min |
| carts         |    26 | 2:24 h | $20.10M |         $28.19M |           0.71 min |
| carts         |    27 | 2:30 h | $22.78M |         $36.63M |           0.62 min |
| checkoutLane  |     3 | 2:38 h | $16.97M |         $38.44M |           0.44 min |
| carts         |    28 | 2:42 h | $25.81M |         $46.85M |           0.55 min |
| customers     |    16 | 2:47 h |  $3.37M |         $42.81M |           0.08 min |
| customers     |    17 | 2:47 h |  $4.37M |         $42.81M |           0.10 min |
| customers     |    18 | 2:47 h |  $5.66M |         $42.81M |           0.13 min |
| customers     |    19 | 2:47 h |  $7.33M |         $44.23M |           0.17 min |
| customers     |    20 | 2:47 h |  $9.50M |         $44.23M |           0.21 min |
| customers     |    21 | 2:47 h | $10.76M |         $42.20M |           0.26 min |
| customers     |    22 | 2:48 h | $12.20M |         $45.41M |           0.27 min |
| carts         |    29 | 2:48 h | $29.24M |         $45.29M |           0.65 min |
| carts         |    30 | 2:50 h | $33.13M |         $49.07M |           0.68 min |
| cashier       |     9 | 4:00 h |  $2.01M |        $159.41M |           0.01 min |
| checkoutLane  |     4 | 6:34 h | $77.42M |        $418.28M |           0.19 min |

## Goal rewards (D11): with and without claiming the department goals

| Goal                   | Reached (no department rewards) | Income/min then |   Reward | Reward ÷ income/min | Reached (rewards claimed) |   Earlier by | Reward ÷ income/min when claimed |
| ---------------------- | ------------------------------: | --------------: | -------: | ------------------: | ------------------------: | -----------: | -------------------------------: |
| orders-100             |                            6:43 |            $350 |     $500 |             1.4 min |                      6:43 |   0 % (0:00) |                          1.4 min |
| ap2-quality-10         |                           14:13 |            $749 |     $500 |             0.7 min |                     11:38 |  18 % (2:35) |                          0.6 min |
| full-market            |                           24:14 |          $10.1K |   $25.0K |             2.5 min |                     22:32 |   7 % (1:42) |                          2.8 min |
| ap2-quality-50         |                           31:05 |          $50.4K |   $33.0K |             0.7 min |                     27:49 |  11 % (3:16) |                          0.8 min |
| made-here              |                           30:26 |          $40.1K |   $65.0K |             1.6 min |                     27:48 |   9 % (2:38) |                          1.6 min |
| ap2-every-stage-3      |                           38:07 |         $153.3K |   $70.0K |             0.5 min |                     36:59 |   3 % (1:08) |                          0.3 min |
| ap2-earned-1000000     |                           38:14 |         $166.3K |  $125.0K |             0.8 min |                     34:41 |   9 % (3:33) |                          0.7 min |
| ap2-orders-1000        |                           38:01 |         $159.0K |  $190.0K |             1.2 min |                     37:24 |   2 % (0:37) |                          0.9 min |
| ap2-two-lanes          |                           53:18 |         $892.8K |  $330.0K |             0.4 min |                     46:41 |  12 % (6:37) |                          0.2 min |
| ap2-full-team          |                               – |               – |  $150.0K |                   – |                         – |            – |                                – |
| ap2-quality-100        |                           46:41 |         $481.3K |  $530.0K |             1.1 min |                     43:22 |   7 % (3:19) |                          0.6 min |
| ap2-every-stage-6      |                          1:16 h |          $3.25M |   $1.90M |             0.6 min |                    1:05 h | 15 % (11:17) |                          0.7 min |
| ap2-earned-100000000   |                          1:25 h |          $4.67M |   $4.50M |             1.0 min |                    1:15 h |  11 % (9:50) |                          0.7 min |
| ap2-orders-5000        |                          2:08 h |         $18.02M |  $12.50M |             0.7 min |                    2:01 h |   5 % (6:50) |                          0.6 min |
| ap2-quality-250        |                          2:42 h |         $31.36M |  $20.00M |             0.6 min |                    2:24 h | 12 % (18:46) |                          0.7 min |
| ap2-earned-10000000000 |                          4:16 h |        $168.39M | $125.00M |             0.7 min |                    4:05 h |  4 % (10:50) |                          0.8 min |
| ap2-quality-500        |                               – |               – | $300.00M |                   – |                         – |            – |                                – |

| Booked sales reached | Rewards claimed | No department rewards | Time saved |
| -------------------- | --------------: | --------------------: | ---------: |
| $10.0K               |           14:16 |                 16:19 |       13 % |
| $100.0K              |           25:04 |                 27:07 |        8 % |
| $1.00M               |           34:41 |                 38:14 |        9 % |
| $10.00M              |           46:57 |                 54:24 |       14 % |
| $100.00M             |          1:15 h |                1:25 h |       11 % |
| $1.00B               |          2:14 h |                2:27 h |        9 % |
| $10.00B              |          4:05 h |                4:16 h |        4 % |

| Minute | Sales, rewards claimed | Sales, no department rewards | Ratio | Rewards ÷ sales |
| ------ | ---------------------: | ---------------------------: | ----: | --------------: |
| 5      |                   $877 |                         $877 |  1.00 |            13 % |
| 10     |                 $3,202 |                       $2,823 |  1.13 |            21 % |
| 20     |                 $28.1K |                       $19.6K |  1.43 |             5 % |
| 30     |                $375.3K |                      $200.5K |  1.87 |            33 % |
| 60     |                $39.18M |                      $19.16M |  2.04 |             3 % |
| 120    |               $650.00M |                     $409.42M |  1.59 |             1 % |
| 240    |                 $9.11B |                       $7.42B |  1.23 |             0 % |
| 480    |                $91.54B |                      $87.65B |  1.04 |             0 % |

## Stage reached (first time)

| Run                                | Department |   q10 |   q25 |    q50 |    q75 |   q100 |   q150 |   q200 |   q250 |   q300 |
| ---------------------------------- | ---------: | ----: | ----: | -----: | -----: | -----: | -----: | -----: | -----: | -----: |
| Active, goal rewards claimed       |     tomato | 11:38 | 22:34 |  27:49 |  33:50 |  43:25 | 1:09 h | 1:38 h | 2:24 h | 3:30 h |
| Active, goal rewards claimed       |        egg | 23:18 | 36:59 |  46:32 | 1:00 h | 1:05 h | 1:35 h | 2:36 h | 4:00 h | 5:36 h |
| Active, goal rewards claimed       |       corn | 21:24 | 24:21 |  35:02 |  43:48 |  52:28 | 1:25 h | 2:24 h | 3:23 h | 5:15 h |
| Active, goal rewards claimed       |     coffee | 19:00 | 25:06 |  36:05 |  38:24 |  49:08 | 1:14 h | 1:49 h | 2:54 h | 3:52 h |
| Active, goal rewards claimed       |      berry | 20:16 | 24:00 |  32:02 |  43:27 |  49:25 | 1:20 h | 2:02 h | 3:12 h | 4:58 h |
| Active, goal rewards claimed       |     garden | 28:03 | 29:58 |  32:30 |  37:46 |  43:22 | 1:08 h | 1:40 h | 2:39 h | 3:43 h |
| Active, goal rewards claimed       |     bakery | 24:10 | 27:49 |  30:21 |  40:19 |  44:50 | 1:13 h | 1:53 h | 3:01 h | 4:15 h |
| Active, goal rewards claimed       |      dairy | 24:47 | 26:30 |  35:14 |  46:19 |  54:34 | 1:27 h | 2:19 h | 3:29 h | 5:13 h |
| Active, no department goal rewards |     tomato | 14:13 | 23:44 |  31:05 |  42:10 |  46:41 | 1:13 h | 1:53 h | 2:42 h | 3:47 h |
| Active, no department goal rewards |        egg | 28:07 | 38:07 | 1:00 h | 1:08 h | 1:16 h | 1:55 h | 2:45 h | 4:10 h | 5:41 h |
| Active, no department goal rewards |       corn | 22:39 | 27:16 |  39:20 |  53:31 | 1:02 h | 1:37 h | 2:36 h | 3:32 h | 5:23 h |
| Active, no department goal rewards |     coffee | 19:59 | 27:32 |  38:13 |  50:20 |  54:23 | 1:26 h | 2:04 h | 3:03 h | 4:04 h |
| Active, no department goal rewards |      berry | 20:51 | 26:27 |  39:21 |  53:31 |  59:49 | 1:33 h | 2:09 h | 3:17 h | 5:09 h |
| Active, no department goal rewards |     garden | 27:57 | 32:34 |  35:25 |  45:05 |  52:56 | 1:20 h | 1:57 h | 2:52 h | 3:55 h |
| Active, no department goal rewards |     bakery | 28:39 | 29:36 |  34:36 |  45:31 |  56:11 | 1:24 h | 2:06 h | 3:10 h | 4:24 h |
| Active, no department goal rewards |      dairy | 26:44 | 28:19 |  36:46 |  51:51 | 1:06 h | 1:39 h | 2:31 h | 3:38 h | 5:24 h |
| Automation, goal rewards claimed   |     tomato | 13:48 | 23:12 |  28:39 |  34:36 |  45:57 | 1:11 h | 1:43 h | 2:37 h | 3:40 h |
| Automation, goal rewards claimed   |        egg | 24:04 | 35:09 |  51:16 | 1:00 h | 1:06 h | 1:38 h | 2:40 h | 3:59 h | 5:34 h |
| Automation, goal rewards claimed   |       corn | 21:54 | 25:33 |  39:16 |  44:16 |  55:18 | 1:27 h | 2:31 h | 3:27 h | 5:17 h |
| Automation, goal rewards claimed   |     coffee | 19:43 | 23:41 |  35:27 |  39:10 |  49:48 | 1:16 h | 1:58 h | 2:58 h | 4:05 h |
| Automation, goal rewards claimed   |      berry | 19:41 | 24:30 |  32:47 |  47:52 |  57:47 | 1:25 h | 2:05 h | 3:16 h | 5:09 h |
| Automation, goal rewards claimed   |     garden | 29:52 | 30:51 |  33:07 |  35:10 |  43:39 | 1:10 h | 1:47 h | 2:42 h | 3:52 h |
| Automation, goal rewards claimed   |     bakery | 24:54 | 28:21 |  30:42 |  40:57 |  48:28 | 1:20 h | 1:56 h | 3:00 h | 4:22 h |
| Automation, goal rewards claimed   |      dairy | 26:08 | 26:52 |  36:39 |  48:53 |  57:55 | 1:35 h | 2:21 h | 3:29 h | 5:23 h |

## Active work: one frozen market, next five minutes, no purchases

| Frozen market (automation run) | Staff only: orders · basket + tips · walkouts | Player helps at till or stand | Throughput gain | Revenue gain |   Player stays at checkout 1 | Throughput gain | Revenue gain | Active player (supply and help) | Throughput gain | Revenue gain |
| ------------------------------ | --------------------------------------------: | ----------------------------: | --------------: | -----------: | ---------------------------: | --------------: | -----------: | ------------------------------: | --------------: | -----------: |
| minute 20                      |                         153 · $33.7K + $0 · 0 |     162 · $34.6K + $5,125 · 0 |             3 % |         18 % |    157 · $33.5K + $14.5K · 0 |            -1 % |         42 % |       161 · $34.8K + $2,604 · 0 |             3 % |         11 % |
| minute 60                      |                        200 · $11.87M + $0 · 0 |    213 · $12.66M + $78.0K · 0 |             7 % |          7 % |   202 · $11.91M + $2.08M · 0 |             0 % |         18 % |      206 · $12.37M + $69.2K · 0 |             4 % |          5 % |
| minute 240                     |                       382 · $669.64M + $0 · 0 |   385 · $674.33M + $1.62M · 0 |             1 % |          1 % | 387 · $681.63M + $91.87M · 0 |             2 % |         16 % |     382 · $669.91M + $3.17M · 0 |             0 % |          1 % |
| minute 480                     |                         402 · $2.99B + $0 · 0 |     398 · $2.97B + $3.74M · 0 |            -1 % |         -1 % |  403 · $3.00B + $210.14M · 0 |             0 % |          7 % |           401 · $2.99B + $0 · 0 |             0 % |          0 % |

Throughput gain compares basket value (orders × prices, no tips); revenue gain adds the personal-service tip.

## AP1 baseline (Premium brand, same layout, tests/sim/marketBot.ts)

| Minute |  Earned | Income/min (since last) | Orders | Purchases | Brand level |
| ------ | ------: | ----------------------: | -----: | --------: | ----------: |
| 5      |    $935 |                    $187 |     64 |        12 |           0 |
| 10     |  $3,053 |                    $424 |    150 |        14 |           0 |
| 20     |  $15.8K |                  $1,273 |    377 |        51 |           2 |
| 30     |  $1.54M |                 $152.9K |    703 |       135 |          14 |
| 60     | $17.69T |                $589.65B |   2090 |       118 |          49 |

## Money safety

| Run                                |      At |  Earned | Peak cash or vault | Top item price | Dearest next level |
| ---------------------------------- | ------: | ------: | -----------------: | -------------: | -----------------: |
| Active, goal rewards claimed       | 480 min | $91.70B |           $595.12M |         $2.74M |           $579.28M |
| Active, no department goal rewards | 480 min | $87.65B |           $560.72M |         $2.70M |           $579.28M |
| Automation, goal rewards claimed   | 480 min | $87.96B |           $947.16M |         $2.71M |           $579.28M |

At the quality cap (500) the dearest item is $29.73M, a full six-item basket $178.36M (with tip $267.54M), and the last quality level $13.16B. The ledger limit is $9007.20T.
